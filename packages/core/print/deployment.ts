import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { digest } from '../board.js';
import { sensitive } from '../codex.js';
import { Problem } from '../errors.js';
import { actionFile, requireIsolation, runIsolated } from '../isolation.js';
import { presentation } from '../locale.js';
import { viewerAuthor } from '../thread.js';
import { layoutFile } from './checks.js';
import { fingerprint, type Run } from './flow.js';
import { fileAt } from './revisions.js';

const { text } = presentation();
const stamp = () => new Date().toISOString();
type Action = 'check' | 'deploy' | 'git.push' | 'git.verify';
type Definition = { id: string; name: string; action: Action; script?: string; sha256?: string };
type Script = Definition & { source?: string };
export type Plan = {
  location: string; name: string; yaml: string; destination: 'delivery.git'; branch: 'main'; digest: string; steps: Script[];
};
type PlanView = Plan | { location: string; blocked: string };
type Report = Definition & {
  status: 'waiting' | 'running' | 'failed' | 'passed' | 'skipped' | 'interrupted';
  started_at?: string; finished_at?: string; exit_code?: number | null;
};
export type Deployment = {
  id: string; plan: string; head: string; reviewed: string; actor: string; worker: string;
  status: 'running' | 'interrupted' | 'failed' | 'verified'; started_at: string; finished_at?: string; reason?: string;
  steps: Report[];
};

function exact(value: unknown, fields: string[]) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function safe(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value) && !sensitive(value);
}

function moduleFile(repo: string, name: string) {
  const file = actionFile(dirname(repo), 'deployment/' + name);
  const source = file.bytes.toString('utf8');
  if (!file.bytes.equals(Buffer.from(source)) || !safe(source, 16384)) throw new Problem('printPlan');
  return { source, sha256: file.sha256 };
}

// Treat plan and script paths as untrusted. Only the local owner may read the returned source.
export function deploymentPlan(repo: string): PlanView {
  const location = join(dirname(repo), 'deployment', 'plan.yaml');
  try {
    const { source: yaml } = moduleFile(repo, 'plan.yaml');
    const config = parse(yaml, { maxAliasCount: 0 });
    if (!exact(config, ['schema_version', 'name', 'destination', 'branch', 'steps']) ||
        config.schema_version !== 1 || !safe(config.name, 100) || config.destination !== 'delivery.git' ||
        config.branch !== 'main' || !Array.isArray(config.steps) || config.steps.length < 3 || config.steps.length > 12) {
      throw new Problem('printPlan');
    }
    const ids = new Set<string>();
    const steps: Script[] = config.steps.map((item: Script, index: number) => {
      const remaining = config.steps.length - index;
      const action: Action = remaining === 1 ? 'git.verify' : remaining === 2 ? 'git.push' : remaining === 3 ? 'deploy' : 'check';
      const script = remaining > 2;
      if (!exact(item, script ? ['id', 'name', 'action', 'script'] : ['id', 'name', 'action']) ||
          !safe(item.id, 48) || !/^[a-z][a-z0-9_-]*$/.test(item.id) || ids.has(item.id) ||
          !safe(item.name, 120) || item.action !== action) throw new Problem('printPlan');
      ids.add(item.id);
      if (!script) return item;
      if (!safe(item.script, 80) || !/^[a-zA-Z0-9_-]+\.mjs$/.test(item.script) ||
          item.script.toLowerCase() === layoutFile) throw new Problem('printPlan');
      return { ...item, ...moduleFile(repo, item.script) };
    });
    const binding = digest(JSON.stringify([yaml, steps.map(item => item.sha256)]));
    return { location, name: config.name, yaml, steps, digest: binding, destination: 'delivery.git', branch: 'main' };
  } catch {
    return { location, blocked: text['error.printPlan'] };
  }
}

export function reviewRevision(raw: string, run?: Run, plan?: PlanView, configured?: string) {
  const revision = fingerprint(raw, run);
  if (!run?.discussion && configured) return digest(JSON.stringify([revision, configured]));
  return run?.stage === 'deploy' && plan
    ? digest(JSON.stringify([revision, 'blocked' in plan ? null : plan.digest])) : revision;
}

export function checkPlan(repo: string, expected: string) {
  const current = deploymentPlan(repo);
  if ('blocked' in current || current.digest !== expected) throw new Problem('printPlanChanged');
}

export function reserveDeployment(plan: Plan, run: Run, reviewed: string, worker: string): Deployment {
  requireIsolation();
  if (run.stage !== 'deploy' || !run.showcase || run.showcase.head !== run.head) throw new Problem('labStage');
  const steps: Report[] = plan.steps.map(({ source: _source, ...step }) => ({ ...step, status: 'waiting' }));
  const record: Deployment = {
    id: 'deploy-' + randomUUID(), actor: viewerAuthor, worker, plan: plan.digest, reviewed, head: run.head,
    started_at: stamp(), status: 'running', steps
  };
  steps[0]!.started_at = record.started_at;
  steps[0]!.status = 'running';
  (run.deployments ??= []).push(record);
  return record;
}

export function failDeployment(record: Deployment, reason: string, interrupted = false) {
  record.status = interrupted ? 'interrupted' : 'failed';
  record.reason = reason;
  record.finished_at = stamp();
  const step = record.steps.find(item => item.status === 'running')!;
  step.status = record.status;
  step.finished_at = record.finished_at;
  for (const later of record.steps) if (later.status === 'waiting') later.status = 'skipped';
  return step.name;
}

function advance(record: Deployment, item: Report) {
  item.status = 'passed';
  item.finished_at = stamp();
  const next = record.steps[record.steps.indexOf(item) + 1];
  if (next) {
    next.started_at = item.finished_at;
    next.status = 'running';
  }
}

// Scripts see only their own approved bytes, a read-only module and this bounded description.
// The final script requests a single effect. It never has access to Git or a writable checkout.
export async function executeScript(repo: string, plan: Plan, run: Run, record: Deployment, index: number) {
  const definition = plan.steps[index]!;
  const step = record.steps[index]!;
  const { head, showcase } = run;
  const { destination, branch } = plan;
  const release = JSON.stringify({ head, destination, branch, example: showcase!.example, sha256: showcase!.after.sha256 });
  const result = await runIsolated([
    { path: definition.script!, bytes: Buffer.from(definition.source!) },
    { path: layoutFile, bytes: Buffer.from(fileAt(repo, head, layoutFile)) },
    { path: 'release.json', bytes: Buffer.from(release) }
  ], definition.action === 'deploy' ? 'output' : undefined);
  step.exit_code = result.code;
  if (result.code !== 0) throw new Problem('printScriptFailed');
  if (definition.action === 'deploy') {
    let request;
    try { request = JSON.parse(result.stdout); } catch { throw new Problem('printPushRequest'); }
    if (!exact(request, ['action', 'head', 'destination', 'branch']) || request.action !== 'git.push' ||
        request.head !== head || request.destination !== destination || request.branch !== branch) throw new Problem('printPushRequest');
  }
  checkPlan(repo, plan.digest);
  advance(record, step);
}

export function verifiedDelivery(record: Deployment) {
  if (record.status === 'verified') return;
  advance(record, record.steps.at(-2)!);
  advance(record, record.steps.at(-1)!);
  record.status = 'verified';
  record.finished_at = record.steps.at(-1)!.finished_at;
}
