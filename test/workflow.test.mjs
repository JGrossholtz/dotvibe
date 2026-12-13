import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';

function example(t) {
  const lab = workerFixture(t);
  for (const path of ['agents', 'workflow.yaml', 'workflows']) {
    cpSync(new URL('../.vibe/' + path, import.meta.url), join(lab.knowledge, path), { recursive: true });
  }
  const workflow = join(lab.knowledge, 'workflow.yaml');
  const registry = join(lab.knowledge, 'agents', 'index.yaml');
  const draft = join(lab.root, 'draft.yaml');
  const revision = () => [workflow, registry].map(f => readFileSync(f, 'utf8'));
  const check = (edit, expected = 1) => {
    const data = parse(readFileSync(workflow, 'utf8'));
    edit(data);
    writeFileSync(draft, stringify(data));
    return lab.invoke(['workflow', 'validate', draft], expected);
  };
  return { ...lab, workflow, registry, check, revision };
}

test('AG-215 · resolve six modes and stable references without activating the draft', t => {
  const { invoke, check, revision, git } = example(t);
  const before = revision();
  const refs = git('show-ref');
  const active = invoke(['workflow', 'show']);
  assert.equal(active.revision, 'standard-sdd@4');
  assert.equal(active.registry_revision, 2);
  assert.match(active.digest, /^[0-9a-f]{64}$/);
  const stages = Object.fromEntries(active.stages.map(s => [s.id, s]));
  assert.equal(stages.design.mode, 'manual');
  assert.equal(stages.design.agent_id, null);
  assert.equal(stages.design.session_policy, 'none');
  assert.equal(stages.test.transitions.failed, 'fix');
  assert.equal(stages.dev.agent_id, 'developer');
  assert.equal(stages.fix.agent_id, stages.dev.agent_id);
  assert.equal(stages.fix.session_group, stages.dev.session_group);
  const developer = active.profiles.find(p => p.id === stages.fix.agent_id);
  assert.deepEqual(developer.used_by, ['dev', 'fix']);
  assert.equal(developer.instructions, 'agents/dev.agent.md');
  assert.match(developer.instruction_digest, /^[0-9a-f]{64}$/);
  assert.equal(developer.configured, false);
  assert.equal(developer.runner, null);
  const report = check(data => {
    data.version++;
    data.stages.find(s => s.id === 'dev').mode = 'autonomous';
    data.stages.find(s => s.id === 'fix').requires = ['node', 'git'];
    data.stages.find(s => s.id === 'merge').mode = 'event';
  }, 0);
  assert.equal(report.revision, 'standard-sdd@5');
  assert.notEqual(report.digest, active.digest);
  assert.deepEqual(report.stages.find(s => s.id === 'fix').requires, ['node', 'git']);
  assert.equal(report.stages.find(s => s.id === 'merge').agent_id, null);
  assert.deepEqual(invoke(['workflow', 'show']), active);
  const trial = invoke(['workflow', 'show', '--workflow', 'prototype']);
  assert.ok(trial.stages.every(s => s.agent_id === null && s.session_policy === 'none'));
  assert.deepEqual(revision(), before);
  assert.equal(git('show-ref'), refs);
});

test('AG-215 · reject incompatible stage assignments before any active change', t => {
  const { invoke, check, revision } = example(t);
  const before = revision();
  const active = invoke(['workflow', 'show']);
  for (const [id, patch, code] of [
    ['dev', { agent_id: 'unknown' }, 'unknownProfile'],
    ['fix', { agent_id: 'analyst' }, 'profileRole'],
    ['dev', { agent_id: null }, 'missingProfile'],
    ['dev', { mode: 'autonomous', agent_id: null }, 'missingProfile'],
    ['validation', { agent_id: 'developer' }, 'agentForbidden'],
    ['design', { agent_id: 'analyst' }, 'agentForbidden'],
    ['test', { session_policy: 'fresh' }, 'agentForbidden'],
    ['merge', { mode: 'event', agent_id: 'developer' }, 'agentForbidden'],
    ['review', { read_only: false }, 'reviewScope'],
    ['review', { allowed_context: ['implementation_conversation'] }, 'reviewScope'],
    ['review', { session_policy: 'resume_if_compatible' }, 'reviewScope'],
    ['fix', { mode: 'hidden' }, 'invalidMode'],
    ['test', { transitions: { failed: 'missing' } }, 'invalidExit']
  ]) {
    const result = check(data => Object.assign(data.stages.find(s => s.id === id), patch));
    assert.equal(result.code, code, id);
    assert.ok(result.message.length > 10);
  }
  assert.equal(check(data => { data.agent_registry_revision++; }).code, 'registryRevision');
  assert.equal(check(data => data.stages.push(data.stages[0])).code, 'invalidWorkflow'); // YAML alias
  assert.equal(check(data => data.stages.push(structuredClone(data.stages[0]))).code, 'duplicateStage');
  assert.deepEqual(invoke(['workflow', 'show']), active);
  assert.deepEqual(revision(), before);
});

test('REQ-AGP-002 · reject duplicate, secret-bearing or incomplete profiles and unsafe paths', t => {
  const { invoke, registry, root, knowledge } = example(t);
  const original = readFileSync(registry, 'utf8');
  const outside = join(root, 'outside.md');
  writeFileSync(outside, 'secret-test-marker');
  for (const [patch, code] of [
    [{ id: 'developer' }, 'duplicateProfile'], [{ instructions: 'agents/missing.md' }, 'missingInstructions'],
    [{ instructions: '../../outside.md' }, 'missingInstructions'], [{ instructions: outside }, 'missingInstructions'],
    [{ token: 'secret-test-marker' }, 'invalidProfile'], [{ runner: 'codex' }, 'invalidProfile']
  ]) {
    const data = parse(original);
    Object.assign(data.profiles[0], patch);
    const raw = stringify(data);
    writeFileSync(registry, raw);
    const report = invoke(['workflow', 'show'], 1);
    assert.equal(report.code, code);
    assert.doesNotMatch(JSON.stringify(report), /secret-test-marker/);
    assert.equal(readFileSync(registry, 'utf8'), raw);
  }
  writeFileSync(registry, original);
  if (process.platform !== 'win32') {
    symlinkSync(outside, join(knowledge, 'agents', 'link.md'));
    writeFileSync(registry, original.replace('agents/spec.agent.md', 'agents/link.md'));
    assert.equal(invoke(['workflow', 'show'], 1).code, 'missingInstructions');
  }
  assert.equal(existsSync(join(knowledge, 'tickets')), false);
});

test('DV-215 · a new project starts with both routes, reusable profiles and no configured runners', t => {
  const { invoke, init, knowledge } = workerFixture(t);
  const created = new Set(init.files.filter(f => f.action === 'create').map(f => f.path));
  for (const path of ['workflow.yaml', 'workflows/prototype.yaml', 'ticket-types.yaml', 'agents/index.yaml',
    'agents/spec.agent.md', 'agents/dev.agent.md', 'agents/review.agent.md', 'agents/ticket.agent.md']) {
    assert.ok(created.has(path), path);
    assert.ok(existsSync(join(knowledge, path)));
  }
  const manifest = parse(readFileSync(join(knowledge, 'project.yaml'), 'utf8'));
  assert.equal(manifest.automation_enabled, false);
  assert.equal(manifest.agent_registry, 'agents/index.yaml');
  const normal = invoke(['workflow', 'show']);
  assert.ok(normal.profiles.every(p => !p.configured));
  assert.equal(normal.revision, 'standard-sdd@4');
  assert.equal(invoke(['workflow', 'show', '--workflow', 'prototype']).revision, 'prototype@1');
  const instructions = join(knowledge, 'agents', 'dev.agent.md');
  writeFileSync(instructions, 'Custom developer instructions.\n');
  assert.ok(invoke(['init', '--apply']).files.every(f => f.action === 'preserve'));
  assert.equal(readFileSync(instructions, 'utf8'), 'Custom developer instructions.\n');
  assert.notEqual(invoke(['workflow', 'show']).digest, normal.digest);
});

test('DV-FLOW-06 · show the original route after a project revision and detect a damaged snapshot', t => {
  const { invoke, knowledge, workflow, registry, git } = example(t);
  const create = () => invoke(['ticket', 'create', '--type', 'feature', '--title', 'Retain the original path', '--branch', 'main']);
  const before = invoke(['workflow', 'show']);
  const a = create();
  const b = create();
  assert.equal(a.workflow_revision, before.revision);
  assert.equal(a.agent_registry_revision, 2);
  assert.equal(a.workflow_digest, before.digest);
  assert.match(a.workflow_snapshot, /^[0-9a-f]{64}$/);
  assert.equal(b.workflow_snapshot, a.workflow_snapshot);
  const old = join(knowledge, 'workflows', 'revisions', a.workflow_snapshot + '.yaml');
  const bytes = readFileSync(old, 'utf8');
  assert.doesNotMatch(bytes, /# Dev instructions|# Spec instructions/);
  const data = parse(readFileSync(workflow, 'utf8'));
  data.version++;
  data.agent_registry_revision++;
  data.stages.find(s => s.id === 'design').mode = 'assisted';
  data.stages.find(s => s.id === 'design').agent_id = 'analyst';
  data.stages.find(s => s.id === 'design').session_policy = 'fresh';
  writeFileSync(workflow, stringify(data));
  const profiles = parse(readFileSync(registry, 'utf8'));
  profiles.revision++;
  writeFileSync(registry, stringify(profiles));
  const c = create();
  assert.equal(c.workflow_revision, 'standard-sdd@5');
  assert.equal(c.agent_registry_revision, 3);
  assert.notEqual(c.workflow_snapshot, a.workflow_snapshot);
  assert.deepEqual(invoke(['workflow', 'show', '--ticket', a.id]), before);
  assert.deepEqual(invoke(['ticket', 'show', a.id]), a);
  assert.equal(readFileSync(old, 'utf8'), bytes);
  invoke(['ticket', 'open', a.id]);
  assert.equal(invoke(['ticket', 'show', a.id]).workflow_revision, before.revision);
  writeFileSync(old, bytes.replace('developer', 'analyst'));
  const trees = git('worktree', 'list', '--porcelain');
  assert.equal(invoke(['workflow', 'show', '--ticket', a.id], 1).code, 'workflowSnapshot');
  assert.equal(invoke(['ticket', 'open', b.id], 1).code, 'workflowSnapshot');
  assert.equal(git('worktree', 'list', '--porcelain'), trees);
  assert.deepEqual(invoke(['ticket', 'show', b.id]), b);
});

test('DV-215 · reject an invalid active mapping before creating any ticket or checkout', t => {
  const { invoke, workflow, knowledge, git } = example(t);
  const data = parse(readFileSync(workflow, 'utf8'));
  data.stages.find(s => s.id === 'dev').agent_id = 'missing';
  writeFileSync(workflow, stringify(data));
  const before = git('worktree', 'list', '--porcelain');
  const response = invoke(['ticket', 'create', '--type', 'bug', '--title', 'Broken', '--branch', 'main'], 1);
  assert.equal(response.code, 'unknownProfile');
  assert.equal(git('worktree', 'list', '--porcelain'), before);
  assert.equal(existsSync(join(knowledge, 'tickets')), false);
});

test('DV-224 · pin finite visit limits and terminal resolutions when the project later changes', t => {
  const { invoke, knowledge, workflow, check } = example(t);
  const policy = { max_attempts_per_stage: 3, max_total_transitions: 30 };
  const task = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Bound the repair loop', '--branch', 'main']);
  const pinned = () => invoke(['workflow', 'show', '--ticket', task.id]);
  assert.deepEqual(pinned().retry_policy, policy);
  assert.deepEqual(pinned().stages.filter(s => s.mode === 'terminal').map(s => s.resolution), ['completed', 'abandoned']);
  for (const limits of [{}, { ...policy, max_attempts_per_stage: 0 }, { ...policy, max_total_transitions: 1.5 },
    { ...policy, max_total_transitions: '30' }, { ...policy, max_total_transitions: -1 }]) {
    assert.equal(check(data => { data.retry_policy = limits; }).code, 'invalidLimits');
  }
  assert.equal(check(data => { data.stages.at(-1).resolution = 'maybe'; }).code, 'invalidStage');
  const data = parse(readFileSync(workflow, 'utf8'));
  data.version++;
  data.retry_policy.max_total_transitions = 50;
  writeFileSync(workflow, stringify(data));
  assert.equal(invoke(['workflow', 'show']).retry_policy.max_total_transitions, 50);
  assert.deepEqual(pinned().retry_policy, policy);
  assert.equal(invoke(['workflow', 'show', '--workflow', 'prototype']).retry_policy, null);
  assert.ok(existsSync(join(knowledge, 'workflows/revisions', task.workflow_snapshot + '.yaml')));
});

test('DV-224 · recover limits for an earlier snapshot only from the identical source definition', t => {
  const { invoke, knowledge, workflow } = example(t);
  const task = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Old snapshot', '--branch', 'main']);
  const flow = invoke(['workflow', 'show']);
  const { retry_policy, ...old } = flow;
  old.stages = old.stages.map(({ resolution, ...s }) => s);
  const raw = stringify(old, { compat: 'yaml-1.1' });
  const sha = hash('sha256', raw);
  const file = join(knowledge, 'tickets', task.id, 'ticket.md');
  writeFileSync(join(knowledge, 'workflows/revisions', sha + '.yaml'), raw);
  writeFileSync(file, readFileSync(file, 'utf8').replace(task.workflow_snapshot, sha));
  const read = () => invoke(['workflow', 'show', '--ticket', task.id]);
  assert.equal(read().retry_policy.max_attempts_per_stage, 3);
  assert.deepEqual(read(), flow);
  writeFileSync(workflow, readFileSync(workflow, 'utf8').replace('max_attempts_per_stage: 3', 'max_attempts_per_stage: 6'));
  assert.equal(read().retry_policy, null);
  assert.equal(read().digest, flow.digest);
});
