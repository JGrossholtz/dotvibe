import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { feature, message } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { publisher } from './publication.mjs';

const stage = (graph, id) => graph.stages.find(s => s.id === id);

test('AG-218 · CLI and publication reject the same closed loop without losing the saved proposal', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  const ticket = () => lab.invoke(['ticket', 'show', id]);
  const before = ticket();
  const refs = lab.git('show-ref');
  const p = await publisher(lab, await lab.start(['--offline']));
  const active = p.read('workflow.yaml');
  const current = await p.current();
  const graph = structuredClone(current.graph);
  const file = join(lab.root, 'loop.json');
  const validate = (status = 0) => {
    writeFileSync(file, JSON.stringify(graph));
    return lab.invoke(['workflow', 'validate', file], status);
  };
  stage(graph, 'test').transitions.failed = 'dev';
  assert.equal(validate().stages.find(s => s.id === 'test').transitions.failed, 'dev');
  const saved = await p.edit({ kind: 'graph', graph });
  assert.equal((await p.preview()).to.digest, saved.workflow.digest);
  graph.version = saved.graph.version;
  // A separate correction cycle leaves a valid delivery route visible through Test.
  stage(graph, 'test').transitions.failed = 'fix';
  stage(graph, 'fix').transitions = { repeat: 'fix' };
  const error = validate(1);
  assert.equal(error.code, 'invalidRoutes');
  assert.match(error.message, /No route to an end \(fix\)/);
  const closed = await p.edit({ kind: 'graph', graph });
  assert.equal((await p.preview(409)).code, 'activationBlocked');
  assert.deepEqual(await p.current(), closed);
  stage(graph, 'fix').transitions.abandon = 'abandoned';
  assert.ok(validate().digest);
  graph.retry_policy.max_total_transitions = 0;
  assert.equal(validate(1).code, 'invalidLimits');
  assert.equal(p.read('workflow.yaml'), active);
  assert.deepEqual(ticket(), before);
  assert.equal(lab.git('show-ref'), refs);
  assert.deepEqual(lab.invoke(['ticket', 'runs', id]), []);
});

test('REQ-GRAPH-004 · putting back a deleted stage retains its row and unrelated YAML comments', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const active = p.read('workflow.yaml').replace('  role: analysis', '  role: analysis # Require explicit approval');
  writeFileSync(p.file('workflow.yaml'), active);
  const graph = (await p.current()).graph;
  const removed = structuredClone(graph);
  removed.stages = removed.stages.filter(s => s.id !== 'fix');
  delete removed.layout.fix;
  for (const stage of removed.stages) for (const [result, target] of Object.entries(stage.transitions ?? {})) {
    if (target === 'fix') delete stage.transitions[result];
  }
  const saved = await p.edit({ kind: 'graph', graph: removed });
  assert.equal(saved.workflow.stages.length, graph.stages.length - 1);
  graph.version = saved.graph.version;
  const restored = await p.edit({ kind: 'graph', graph });
  assert.deepEqual(restored.graph, graph);
  [graph.stages[3], graph.stages[4]] = [graph.stages[4], graph.stages[3]];
  assert.deepEqual((await p.edit({ kind: 'graph', graph })).graph, graph);
  const preview = await p.preview();
  assert.doesNotMatch(preview.workflow_patch, /^[-+] .*explicit approval/m);
  assert.equal(p.read('workflow.yaml'), active);
});

test('MT-GRAPH-005 · opening JSON validates the current draft and profiles without saving a receipt', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const active = await p.current();
  const before = p.read('workflow.yaml');
  const graph = structuredClone(active.graph);
  graph.layout.test[0] += 120;
  const inspect = async (json, status, revision = active.revision) => {
    const response = await p.viewer('/v1/workflow/validate', message({ json }, revision, 'open-draft'));
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body).slice(0, 130));
    return body;
  };
  assert.deepEqual(await inspect(JSON.stringify(graph), 200), graph);
  const duplicate = JSON.stringify(graph).replace('{', '{"version":4,');
  assert.equal((await inspect(duplicate, 409)).code, 'invalidWorkflow');
  assert.equal((await inspect('id: standard-sdd', 409)).code, 'invalidWorkflow');
  assert.equal((await inspect(JSON.stringify({ ...graph, version: 41 }), 409)).code, 'invalidWorkflow');
  stage(graph, 'dev').agent_id = 'reviewer';
  assert.equal((await inspect(JSON.stringify(graph), 409)).code, 'profileRole');
  assert.deepEqual(await p.current(), active);
  stage(graph, 'dev').agent_id = 'developer';
  const next = await p.edit({ kind: 'graph', graph });
  assert.equal((await inspect(JSON.stringify(graph), 409)).code, 'concurrentEdit');
  const later = { ...graph, version: next.graph.version };
  later.layout.test[0] += 70;
  assert.deepEqual(await inspect(JSON.stringify(later), 200, next.revision), later);
  assert.deepEqual(await p.current(), next);
  assert.equal(p.read('workflow.yaml'), before);
});

test('REQ-GRAPH-004 · require supported execution paths even when all stages reach a terminal', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const active = p.read('workflow.yaml');
  const template = (await p.current()).graph;
  for (const edit of [
    graph => { delete stage(graph, 'test').transitions.failed; },
    graph => { stage(graph, 'design').transitions = { reviewed: 'dev' }; },
    graph => { stage(graph, 'fix').transitions.abandon = 'dev'; },
    graph => { stage(graph, 'review').transitions.skip = 'dev'; },
    graph => { stage(graph, 'validation').transitions.revise_spec = 'fix'; },
    graph => { stage(graph, 'dev').transitions.completed = 'fix'; },
    graph => { stage(graph, 'merge').transitions.candidate_changed = 'fix'; }
  ]) {
    const graph = structuredClone(template);
    graph.version = (await p.current()).graph.version;
    edit(graph);
    const draft = await p.edit({ kind: 'graph', graph });
    assert.equal((await p.preview(409)).code, 'activationBlocked');
    assert.deepEqual(await p.current(), draft);
    assert.equal(p.read('workflow.yaml'), active);
  }
  template.version = (await p.current()).graph.version;
  stage(template, 'design').transitions.completed = 'proof';
  template.stages.push({ id: 'proof', mode: 'manual', session_policy: 'none', transitions: { completed: 'dev' } });
  template.layout.proof = [608, 612];
  const saved = await p.edit({ kind: 'graph', graph: template });
  assert.equal((await p.preview()).to.digest, saved.workflow.digest);
  assert.equal(p.read('workflow.yaml'), active);
});
