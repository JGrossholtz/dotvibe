import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { feature } from './conversation.mjs';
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
