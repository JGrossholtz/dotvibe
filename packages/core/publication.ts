import { randomUUID } from 'node:crypto';
import { parseDocument } from 'yaml';
import { agentView, configureAgent } from './agent-settings.js';
import { lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { checkActivation } from './activation.js';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { draftScope, readDraft, workflowEditor, type Draft } from './drafts.js';
import { Problem } from './errors.js';
import { markdownDiff } from './spec-history.js';
import { viewerAuthor } from './thread.js';
import { type Project, writeAtomic } from './tickets.js';
import { checkEntry, loadWorkflow, readKnowledge, snapshotOf, sourcePaths, sources, storeWorkflow, type Workflow } from './workflow.js';

type Pair = ReturnType<typeof sources>;
const hash = (value: unknown) => digest(JSON.stringify(value));
const ref = (flow: Workflow) => ({ revision: flow.revision, registry: flow.registry_revision,
  digest: flow.digest, snapshot: snapshotOf(flow).snapshot });

function selection(flow: Workflow, id: string) {
  const step = flow.stages.find(s => s.id === id);
  return step ? { mode: step.mode, agent: step.assigned_agent ?? step.agent_id, policy: step.session_policy, group: step.session_group } : null;
}

export function workflowChanges(before: Workflow, after: Workflow) {
  const all = (a: { id: string }[], b: { id: string }[]) => new Set([...a, ...b].map(row => row.id));
  const profiles = [...all(before.profiles, after.profiles)].flatMap(id => {
    const a = before.profiles.find(p => p.id === id) ?? null;
    const b = after.profiles.find(p => p.id === id) ?? null;
    return isDeepStrictEqual(a, b) ? [] : [{ id, before: a, after: b }];
  });
  const stages = [...all(before.stages, after.stages)].filter(id => {
    const a = before.stages.find(s => s.id === id);
    const b = after.stages.find(s => s.id === id);
    return !isDeepStrictEqual(a, b) || profiles.some(p => p.id === (a?.assigned_agent ?? a?.agent_id) || p.id === (b?.assigned_agent ?? b?.agent_id));
  });
  const policies = stages.map(id => ({ id, before: selection(before, id), after: selection(after, id) }));
  return { from: ref(before), to: ref(after), stages, profiles, policies };
}

// The manual trial template uses the same registry. Its YAML stays untouched.
function prototypeChange(project: Project, before: Pair, after: Pair) {
  if (before.registry === after.registry || !lstatSync(join(project.knowledge, 'workflows/prototype.yaml'),
    { throwIfNoEntry: false })) return null;
  const workflow = readKnowledge(project.knowledge, 'workflows/prototype.yaml');
  const using = (files: Pair) => {
    const flow = loadWorkflow(project, { workflow, registry: files.registry, documents: files.documents });
    checkEntry(flow, true);
    return ref(flow);
  };
  return { from: using(before), to: using(after) };
}

function inspect(db: DatabaseSync, project: Project, direct?: Draft) {
  const editor = workflowEditor(db, project);
  if (editor.conflict) throw new Problem('concurrentEdit');
  const scope = draftScope(project);
  const draft = direct ?? readDraft(db, scope);
  if (!draft) throw new Problem('noWorkflowDraft');
  const paths = sourcePaths(project);
  // A project may choose a workflow name, but it cannot redirect a publication to other records.
  if (!/^(?:workflow|workflows\/[\w-]+)\.yaml$/.test(paths.workflow) || paths.workflow === 'workflows/prototype.yaml'
      || !/^agents\/[\w-]+\.yaml$/.test(paths.registry)) throw new Problem('unsafePath');
  const before = sources(project);
  const after = draft.raw;
  const from = loadWorkflow(project, before), to = loadWorkflow(project, after);
  if (from.digest !== draft.base || to.digest !== draft.digest) throw new Problem('concurrentEdit');
  if (db.prepare("SELECT 1 FROM workflow_publications WHERE scope = ? AND json_extract(receipt, '$.to.revision') = ?")
      .get(scope, to.revision)) throw new Problem('concurrentEdit');
  if (to.revision !== from.id + '@' + (Number(from.revision.split('@')[1]) + 1)
      || to.registry_revision !== from.registry_revision + Number(before.registry !== after.registry)) {
    throw new Problem('registryRevision');
  }
  if ([before.workflow, before.registry, after.workflow, after.registry, ...Object.values(after.documents ?? {})].some(sensitive)) {
    throw new Problem('privateInput');
  }
  checkActivation(to);
  const changes = workflowChanges(from, to);
  const instruction_patches = to.profiles.flatMap(p => {
    const text = after.documents?.[p.instructions];
    if (!text) return [];
    const old = from.profiles.find(a => a.id === p.id);
    return [{ id: p.id, file: p.instructions, patch: markdownDiff(old ? readKnowledge(project.knowledge, old.instructions) : '', text) }];
  });
  const preview = { ...changes, instruction_patches, paths, prototype: prototypeChange(project, before, after),
    workflow_patch: markdownDiff(before.workflow, after.workflow),
    registry_patch: before.registry === after.registry ? '' : markdownDiff(before.registry, after.registry) };
  return { before, after, scope, paths, preview: { ...preview, revision: hash([scope, editor.revision, preview]) } };
}

export function previewPublication(db: DatabaseSync, project: Project) {
  return inspect(db, project).preview;
}

type Preview = ReturnType<typeof previewPublication>;
type Receipt = Pick<Preview, 'from' | 'to' | 'stages' | 'revision' | 'prototype'> & { actor: string; at: string };
type Intent = { before: Pair; after: Pair; paths: Pair; receipt: Receipt; key: string; fingerprint: string; retained?: Draft };

// The old and new sources are private and needed only while completing the reviewed write.
export function initPublications(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workflow_intents (scope TEXT PRIMARY KEY, intent TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS workflow_publications (
      scope TEXT, previous TEXT, current TEXT, receipt TEXT NOT NULL, PRIMARY KEY(scope, current)
    ) STRICT;
  `);
}

export function recoverPublication(db: DatabaseSync, project: Project) {
  const scope = draftScope(project);
  const row = db.prepare('SELECT intent FROM workflow_intents WHERE scope = ?').get(scope);
  if (!row) return;
  const { before, after, paths, receipt, key, fingerprint, retained }: Intent = JSON.parse(String(row.intent));
  const current = sources(project);
  const inputs = ['registry', 'workflow'] as const;
  if (!isDeepStrictEqual(paths, sourcePaths(project))
      || inputs.some(k => current[k] !== before[k] && current[k] !== after[k])) throw new Problem('uncertainCommand');
  const from = loadWorkflow(project, before), to = loadWorkflow(project, after);
  if (!isDeepStrictEqual(ref(from), receipt.from) || !isDeepStrictEqual(ref(to), receipt.to)
      || !isDeepStrictEqual(prototypeChange(project, before, after), receipt.prototype)) throw new Problem('uncertainCommand');
  for (const [path, content] of Object.entries(after.documents ?? {})) {
    const stage = to.stages.some(s => s.prompt_file === path);
    if (!stage && !to.profiles.some(p => p.instructions === path || p.guide === path)) continue;
    const folder = stage ? 'stages' : 'agents';
    if (path !== folder + '/revisions/' + digest(content) + (stage ? '.md' : '.agent.md')) throw new Problem('unsafePath');
    const root = join(project.knowledge, folder);
    if (stage && !lstatSync(root, { throwIfNoEntry: false })) mkdirSync(root, { mode: 0o700 });
    const dir = join(root, 'revisions');
    if (!lstatSync(root).isDirectory()) throw new Problem('unsafePath');
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
    if (!lstatSync(dir).isDirectory()) throw new Problem('unsafePath');
    const file = join(project.knowledge, path);
    if (!lstatSync(file, { throwIfNoEntry: false })) writeFileSync(file, content, { flag: 'wx', mode: 0o600, flush: true });
    if (readKnowledge(project.knowledge, path) !== content) throw new Problem('uncertainCommand');
  }
  storeWorkflow(project, from);
  storeWorkflow(project, to);
  for (const k of inputs) {
    if (current[k] === after[k]) continue;
    if (readKnowledge(project.knowledge, paths[k]) !== before[k]) throw new Problem('uncertainCommand');
    writeAtomic(join(project.knowledge, paths[k]), after[k]);
  }
  if (loadWorkflow(project).digest !== to.digest) throw new Problem('uncertainCommand');
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = JSON.stringify(receipt);
    const remember = db.prepare('INSERT INTO workflow_publications VALUES (?, ?, ?, ?)');
    remember.run(scope, from.digest, to.digest, result);
    if (receipt.prototype) {
      const pair = receipt.prototype;
      remember.run(scope, pair.from.digest, pair.to.digest, JSON.stringify(pair));
    }
    db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(key, fingerprint, result);
    if (retained) db.prepare('INSERT OR REPLACE INTO workflow_drafts VALUES (?, ?)').run(scope, JSON.stringify(retained));
    else db.prepare('DELETE FROM workflow_drafts WHERE scope = ?').run(scope);
    db.prepare('DELETE FROM workflow_intents WHERE scope = ?').run(scope);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function publishWorkflow(db: DatabaseSync, project: Project, key: string, expected: string, data: Record<string, unknown>) {
  if (Object.keys(data).length !== 1 || data.action !== 'publish') throw new Problem('invalidRequest');
  const fingerprint = hash(['publish', draftScope(project), expected, viewerAuthor]);
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    return JSON.parse(String(saved.result)) as Receipt;
  }
  const { before, after, paths, scope, preview } = inspect(db, project);
  if (preview.revision !== expected) throw new Problem('concurrentEdit');
  const { from, to, stages, revision, prototype } = preview;
  const receipt = { from, to, stages, revision, prototype, actor: viewerAuthor, at: new Date().toISOString() };
  const intent: Intent = { before, after, paths, receipt, key, fingerprint };
  db.prepare('INSERT INTO workflow_intents VALUES (?, ?)').run(scope, JSON.stringify(intent));
  recoverPublication(db, project);
  return receipt;
}

// Agent preferences take effect on Save. Never use a pending route as the publication source.
export function projectAgents(db: DatabaseSync, project: Project, command?: {
  id: string; revision: string; body: Record<string, unknown>
}): ReturnType<typeof agentView> {
  const editor = workflowEditor(db, project);
  const scope = draftScope(project);
  const raw = sources(project);
  const active = loadWorkflow(project, raw);
  const view = () => agentView(project, 'project', raw, active, editor.revision, false, editor.conflict);
  if (!command) return view();
  const fingerprint = hash(['agent-save', scope, command.revision, command.body]);
  const prior = db.prepare('SELECT fingerprint FROM commands WHERE id = ?').get(command.id);
  if (prior) {
    if (prior.fingerprint !== fingerprint) throw new Problem('requestConflict');
    return view();
  }
  if (editor.conflict || editor.revision !== command.revision) throw new Problem('concurrentEdit');
  const unique = randomUUID();
  const changed = configureAgent(raw, active, active, command.body, false, unique);
  const next = loadWorkflow(project, changed);
  const { before, after, paths, preview } = inspect(db, project, { raw: changed, base: active.digest, digest: next.digest });
  const { from, to, stages, revision, prototype } = preview;
  const receipt = { from, to, stages, revision, prototype, actor: viewerAuthor, at: new Date().toISOString() };
  const intent: Intent = { before, after, paths, receipt, key: command.id, fingerprint };
  const pending = readDraft(db, scope);
  if (pending) {
    // Replay the same narrow edit on the private draft. Keep its other changes for review.
    const files = configureAgent(pending.raw, active, editor.workflow, command.body, false, unique);
    const flow = parseDocument(files.workflow);
    flow.set('version', Number(next.revision.split('@')[1]) + 1);
    const registry = parseDocument(files.registry);
    const changedProfiles = !isDeepStrictEqual(registry.toJS().profiles, parseDocument(after.registry).toJS().profiles);
    const registryRevision = next.registry_revision + Number(changedProfiles);
    flow.set('agent_registry_revision', registryRevision);
    registry.set('revision', registryRevision);
    files.workflow = flow.toString();
    files.registry = changedProfiles ? registry.toString() : after.registry;
    intent.retained = { base: next.digest, raw: files, digest: loadWorkflow(project, files).digest };
  }
  db.prepare('INSERT INTO workflow_intents VALUES (?, ?)').run(scope, JSON.stringify(intent));
  recoverPublication(db, project);
  return projectAgents(db, project);
}
