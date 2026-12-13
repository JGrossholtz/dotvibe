import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse, stringify } from 'yaml';
import { feature, message } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { policy, publisher } from './publication.mjs';

const stage = (graph, id) => graph.stages.find(s => s.id === id);
const propose = graph => ({ kind: 'graph', graph });

test('DV-FLOW-04 · a text proposal, viewer edit and restart preserve IDs, arrows and exact layout', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const active = lab.invoke(['ticket', 'show', id]);
  const refs = lab.git('show-ref');
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  const before = p.read('workflow.yaml');
  const registry = p.read('agents/index.yaml');
  const current = await p.current();
  assert.deepEqual(current.graph, parse(before));
  const read = () => lab.invoke(['workflow', 'draft']);
  const cli = read();
  assert.deepEqual(cli.graph, current.graph);
  assert.equal(cli.revision, current.revision);
  const path = join(lab.root, 'suggestion.yml');
  const suggestion = cli.graph;
  suggestion.stages.push({ id: 'check_copy', name: 'Test copy', mode: 'manual', session_policy: 'none',
    transitions: { passed: 'review', failed: 'fix' } });
  suggestion.layout.check_copy = [-118, 720];
  writeFileSync(path, stringify(suggestion));
  const args = ['workflow', 'draft', path, '--revision', cli.revision, '--request-id', 'save-copy'];
  const initial = lab.invoke(args);
  assert.equal(initial.has_draft, true);
  assert.equal(initial.graph.version, 5);
  assert.deepEqual(initial.graph, { ...suggestion, version: 5 });
  const shifted = structuredClone(initial.graph);
  shifted.layout.check_copy = [420, 521];
  stage(shifted, 'check_copy').name = 'Review the print';
  const after = await p.edit(propose(shifted));
  assert.deepEqual(after.graph, shifted);
  assert.deepEqual(stage(after.workflow, 'check_copy').transitions, { passed: 'review', failed: 'fix' });
  assert.equal((await p.preview(409)).code, 'activationBlocked');
  assert.equal(lab.invoke(args.slice(0, -2), 1).code, 'concurrentEdit');
  lab.invoke(['stop']);
  await daemon.closed;
  const reopened = await publisher(lab, await lab.start(['--offline']));
  assert.deepEqual(await reopened.current(), after);
  assert.deepEqual(lab.invoke(args), initial);
  assert.deepEqual(read().graph, shifted);
  assert.deepEqual(lab.invoke(['ticket', 'show', id]), active);
  assert.deepEqual(lab.invoke(['ticket', 'runs', id]), []);
  assert.equal(lab.git('show-ref'), refs);
  assert.equal(p.read('workflow.yaml'), before);
  assert.equal(p.read('agents/index.yaml'), registry);
});

test('REQ-GRAPH-001 · moving a stage after a policy change preserves untouched YAML and active pins', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  const p = await publisher(lab, await lab.start(['--offline']));
  const source = p.file('workflow.yaml');
  const original = p.read('workflow.yaml').replace('  role: analysis', '  role: analysis # Require explicit approval');
  writeFileSync(source, original);
  const edited = await p.edit(policy);
  const before = await p.preview();
  const moved = structuredClone(edited.graph);
  moved.layout.test = [717, 400];
  const saved = await p.edit(propose(moved));
  assert.deepEqual(saved.graph, moved);
  const preview = await p.preview();
  assert.deepEqual(preview.policies, before.policies);
  assert.deepEqual(preview.stages, ['fix']);
  assert.match(preview.workflow_patch, /\+\s+- 717/);
  assert.doesNotMatch(preview.workflow_patch, /^[-+] .*explicit approval/m);
  assert.equal(p.read('workflow.yaml'), original);
  await p.publish(preview);
  assert.deepEqual(parse(p.read('workflow.yaml')), moved);
  assert.match(p.read('workflow.yaml'), /# Require explicit approval/);
  assert.equal(lab.invoke(['ticket', 'show', id]).workflow_revision, 'standard-sdd@4');
});

test('REQ-GRAPH-002 · reject malformed and duplicate proposals without replacing the private draft', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const current = await p.edit(policy);
  assert.ok(current.graph);
  const deny = async (edit, code) => {
    const graph = structuredClone(current.graph);
    edit(graph);
    const response = await p.viewer('/v1/workflow/drafts', message(propose(graph), current.revision));
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, code);
  };
  await deny(g => { stage(g, 'test').transitions.Passed = 'dev'; }, 'duplicateExit');
  await deny(g => { stage(g, 'test').transitions['if (x)'] = 'dev'; }, 'invalidExit');
  await deny(g => { stage(g, 'test').transitions.passed = 'missing'; }, 'invalidExit');
  await deny(g => { stage(g, 'done').transitions = { completed: 'spec' }; }, 'invalidExit');
  await deny(g => { stage(g, 'dev').agent_id = 'reviewer'; }, 'profileRole');
  await deny(g => { g.layout.dev = [3.1, 0]; }, 'invalidLayout');
  await deny(g => { g.layout.ghost = [3, 0]; }, 'invalidLayout');
  await deny(g => { delete g.layout.test; }, 'invalidLayout');
  await deny(g => { g.stages.push(g.stages[0]); }, 'duplicateStage');
  await deny(g => { g.start = 'missing'; }, 'invalidExit');
  await deny(g => { stage(g, 'dev').name = 'sk-' + 'sample'.repeat(4); }, 'privateInput');
  await deny(g => { g.version = 100; }, 'invalidWorkflow');
  await deny(g => { stage(g, 'dev').script = 'ignored'; }, 'invalidStage');
  await deny(g => { g.agent_registry_revision++; }, 'registryRevision');
  await deny(g => { stage(g, 'dev').name = 'bad\nname'; }, 'invalidStage');
  await deny(g => { stage(g, 'review').gates = [{ type: 'human_approval', key: 'secret' }]; }, 'invalidStage');
  const path = join(lab.root, 'repeated.yml');
  writeFileSync(path, stringify(current.graph).replace('passed: review', 'passed: review\n      passed: dev'));
  assert.equal(lab.invoke(['workflow', 'draft', path, '--revision', current.revision], 1).code, 'invalidWorkflow');
  assert.deepEqual(await p.current(), current);
});

test('DV-217 · unknown workflow extensions never enter the editor or disappear in a graph rewrite', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const { graph } = await p.current();
  const original = p.read('workflow.yaml') + 'custom_input: private-configuration\n';
  writeFileSync(p.file('workflow.yaml'), original);
  const view = await p.current();
  assert.equal(view.graph, null);
  assert.ok(!JSON.stringify(view).includes('private-configuration'));
  assert.equal((await p.edit(propose(graph), 409)).code, 'invalidWorkflow');
  assert.equal(p.read('workflow.yaml'), original);
  assert.equal((await p.current()).has_draft, false);
});

test('DV-217 · a draft cannot enable an undeclared effect or the pending Merge return', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const active = await p.current();
  const original = p.read('workflow.yaml');
  for (const change of [
    graph => { stage(graph, 'merge').transitions.candidate_changed = 'fix'; },
    graph => { stage(graph, 'test').transitions.skip = 'dev'; },
    graph => { stage(graph, 'design').action = 'project.deploy'; },
    graph => { stage(graph, 'dev').mode = 'autonomous'; },
    graph => { stage(graph, 'dev').requires = ['publish']; },
    graph => { stage(graph, 'spec').transitions.approved = 'review'; }
  ]) {
    const graph = structuredClone(active.graph);
    change(graph);
    const draft = await p.edit(propose(graph));
    assert.deepEqual(draft.graph, { ...graph, version: 5 });
    assert.equal((await p.preview(409)).code, 'activationBlocked');
    assert.deepEqual(await p.current(), draft);
    await p.edit({ kind: 'discard' });
    assert.equal(p.read('workflow.yaml'), original);
  }
});
