import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse, parseDocument } from 'yaml';

const read = file => readFileSync(file, 'utf8');
const raw = read(process.argv[2] ?? 'locales/en-US.json');
const source = JSON.parse(raw);
// JSON.parse keeps the last value silently. Inspect the original pairs before checking the labels.
const seen = new Set();
for (const { key } of parseDocument(raw, { schema: 'json', uniqueKeys: false }).contents.items) {
  if (seen.has(key.value)) {
    console.error('Duplicate en-US key', key.value);
    process.exitCode = 1;
  }
  seen.add(key.value);
}
const required = new Set(['type.epic', 'count.tickets']);
const parameters = {
  'docs.draftRange': 'first last total',
  'docs.openSection': 'name',
  'audit.classify': 'path',
  'epic.dependsOn': 'tickets',
  'ticket.stageEntered': 'stage',
  'epic.child': 'number',
  'epic.childField': 'number field',
  'epic.tag': 'name',
  'ticket.abandonReceipt': 'reason',
  'sessions.pick': 'stage',
  'sessions.name': 'number',
  'agent.configure': 'stage',
  'agent.gear': 'stage',
  'agent.edit': 'agent',
  'agent.copy': 'name',
  'agent.sessionOther': 'stage',
  'agent.shared': 'stages',
  'ticket.step': 'index total',
  'ticket.pinned': 'revision',
  'deploy.exit': 'code',
  'deploy.started': 'digest commit',
  'deploy.stopped': 'step reason',
  'deploy.verified': 'commit',
  'validation.unit': 'width height',
  'validation.retained': 'date',
  'validation.summary': 'size margin',
  'validation.expected': 'width height',
  'validation.stepExample': 'size margin',
  'validation.stepLimit': 'below',
  'validation.answer': 'margin below',
  'validation.accepted': 'commit',
  'lab.openDecision': 'id',
  'lab.mergeApproved': 'commit',
  'lab.merged': 'commit',
  'lab.pushApproved': 'commit',
  'lab.pushed': 'commit',
  'lab.rechecked': 'commit',
  'lab.globalFailure': 'cases',
  'lab.globalSuccess': 'count commit',
  'lab.checkCount': 'passed failed',
  'lab.testCommit': 'spec design',
  'lab.devPass': 'commit',
  'lab.specDraft': 'size margin',
  'lab.specDecision': 'commit',
  'lab.designDecision': 'commit',
  'lab.designEdit': 'field',
  'attachment.inspect': 'sequence', 'attachment.limit': 'size', 'attachment.mib': 'value', 'attachment.kib': 'value',
  'cli.ticket': 'id title type workflow_revision stage repository branch version',
  'cli.workspace': 'id branch base path', 'cli.preview': 'path', 'cli.removed': 'path',
  'cli.pendingExports': 'count'
};

// Literal catalog lookups, including conditional keys. TypeScript checks the indexed accesses too.
for (const dir of ['apps/cli', 'apps/viewer', 'packages/core']) {
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    const code = read(join(dir, name));
    for (const [access] of code.matchAll(/\b(?:text|textCatalog)\[[^\]]+\]|\bformat\([^,]+,/g)) {
      for (const [, key] of access.matchAll(/['"]([a-z][A-Za-z]*\.[\w.]+)['"]/g)) required.add(key);
    }
    for (const [, codeId] of code.matchAll(/new Problem\(['"](\w+)['"](?=[,)])/g)) {
      required.add(codeId === 'usage' ? 'cli.usage' : 'error.' + codeId);
    }
  }
}
for (const [, key] of read('tools/reader.html').matchAll(/\btr\('([^']+)'\)/g)) required.add(key);

// Stored identifiers, additional editor choices, adapter failures and reserved navigation labels.
const mapping = parse(read('templates/ticket-types.yaml'));
for (const type of Object.keys(mapping.types)) required.add('type.' + type);
for (const path of [...Object.values(mapping.workflows), 'print/workflow.yaml']) {
  for (const stage of parse(read(join('templates', path))).stages) {
    required.add('stage.' + stage.id);
    required.add('mode.' + (stage.terminal ? 'terminal' : stage.mode));
    required.add('policy.' + (stage.session_policy ?? 'none'));
  }
}
for (const choice of ['standard', 'guided', 'correction', 'retry', 'architecture', 'coverage', 'code', 'regression', 'limit']) {
  required.add('lab.' + choice);
  required.add('lab.' + choice + 'Hint');
}
for (const [prefix, names] of Object.entries({
  audit: 'chat code available inconsistent different modified missing specs tests architecture docs source none unseen '
    + 'uncommitted private link binary large omitted reading synthesis writing paused complete conflicts gaps base reload column ready',
  'epic.color': 'teal blue lavender rose amber sage',
  effort: 'none minimal low medium high xhigh max',
  // Retain labels from earlier agent access and session layouts in the fallback catalog.
  projectAccess: 'ready',
  epic: 'intro',
  sessions: 'scope emptyAgent',
  claude: 'live initial grant check granted',
  agent: 'byStage intro noSession',
  agents: 'live access grant cost initial resume granted',
  definition: 'role description responsibility code operation source target from to mechanism protocol data policy error version',
  'deploy.status': 'waiting running failed passed skipped interrupted',
  lab: 'discussInfo settings validator renderer contract levelUnit levelIntegration levelSystem',
  coverage: 'linked covered validated exempt no_tests pending awaiting_approval not_run rerun_required fail blocked missing_evidence pass '
    + 'contract_changed requirement_changed test_changed code_changed knowledge_changed prior_record incomplete_inputs expired unavailable conflicting_results incomplete_history no_pass unit integration manual agentic',
  route: 'start duplicateStage duplicateExit endpoint noEnd noExit terminal limits noCompletion unreachable missing unsupported',
  change: 'pending stale conflict approved rejected unverified',
  control: 'automatic busy stopping paused checking connecting interactive uncertain review pause open stop started closed resume switch',
  trial: 'requirements changes tests independent_review human_approval branch_checks checkRequired checkStale checkFailed additionalTests runReserved targetChanged preparationRequired',
  integration: 'remoteGate targetChanged targetOccupied additionalTests uncommittedInputs patchUnavailable decisionExpired checkStale gatePending checkRequired uncertainCommand',
  review: 'trackingChanged headChanged baseChanged hostBlocked reviewRequired checksRequired refreshRequired',
  transition: 'reasonRequired interventionPending humanRequired checkRequired checkMismatch checkStale exitUnavailable transitionChanged transitionBusy transitionLimit gatePending',
  label: 'immediate', action: 'prototype abandon integrate', workflow: 'title agent session',
  error: 'invalidCatalog providerFailed', handoff: 'clean dirty', mode: 'autonomous event',
  board: 'kanban list backlog prototypes decisions specs agents configuration history.abandon history.reopen',
  release: 'planned preparing candidate published canceled exploratory',
  status: 'blocked planned awaiting_review manual done abandoned waiting_input queued working',
  discussion: 'question answer correction proposal handoff decision result transition attachment',
  inbox: 'question review record evidence',
  spec: 'waiting_input stale pending awaiting_approval approved workspace_changed knowledge_changed instructions_changed answers_changed',
  turn: 'fresh resume recovery running completed failed cancelling cancelled uncertain accepted connected model_verified turn_started responding'
})) {
  for (const id of names.split(' ')) required.add(prefix + '.' + id);
}

const problems = new Set();
for (const key of new Set([...required, ...Object.keys(parameters), ...Object.keys(source)])) {
  const value = source[key];
  const plural = key.startsWith('count.') || ['cli.pendingExports', 'turn.new', 'handoff.decisions'].includes(key);
  const forms = plural ? [value?.one, value?.other] : [value];
  const expected = (parameters[key] ?? (plural ? 'count' : '')).split(' ').filter(Boolean).sort().join(' ');
  for (const form of forms) {
    const actual = typeof form === 'string' && [...form.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(' ');
    if (actual !== expected || !form.trim() || /[{}]/.test(form.replace(/\{\w+\}/g, ''))) problems.add(key);
  }
}
if (problems.size) {
  console.error('Missing or invalid en-US messages', [...problems].sort().join(', '));
  process.exitCode = 1;
} else console.log('Checked en-US messages', Object.keys(source).length);
