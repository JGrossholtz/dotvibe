import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import { graphIssues, simulate } from '../dist/packages/core/graph-routes.js';

const seed = () => parse(readFileSync('templates/workflow.yaml', 'utf8'));
const stage = (graph, id) => graph.stages.find(s => s.id === id);
const toTest = ['start', 'approved', 'completed', 'completed'];
const toValidation = [...toTest, 'passed', 'ready'];

test('MT-GRAPH-003 · walk correction, rejection, revision, delivery and both abandonment routes', () => {
  const graph = seed();
  const original = structuredClone(graph);
  assert.deepEqual(graphIssues(graph), []);
  const returns = [...toValidation, 'revise_spec', ...toTest.slice(1), 'failed', 'completed', 'passed', 'ready', 'rejected'];
  const trace = simulate(graph, returns);
  assert.equal(trace.state, 'open');
  assert.equal(trace.history[0].stage, 'backlog');
  assert.equal(trace.history[0].visit, 1);
  assert.equal(trace.history[0].outcome, 'start');
  assert.deepEqual(trace.history.at(-1), { stage: 'fix', visit: 2 });
  assert.equal(trace.history.filter(step => step.stage === 'spec').length, 2);
  assert.equal(simulate(graph, [...toValidation, 'abandon']).state, 'abandoned');
  assert.equal(simulate(graph, [...toTest, 'failed', 'abandon']).state, 'abandoned');
  const done = simulate(graph, [...toTest, 'failed', 'completed', 'passed', 'ready', 'approved', 'merged']);
  assert.equal(done.state, 'completed');
  assert.deepEqual(done.history.at(-1), { stage: 'done', visit: 1 });
  assert.deepEqual(graph, original);
});

test('AG-218 · stop before a fourth Test visit and distinguish the total budget from visits', () => {
  const graph = seed();
  const cycle = ['failed', 'completed'];
  const outcomes = [...toTest, ...cycle, ...cycle, ...cycle];
  const walk = simulate(graph, outcomes);
  assert.equal(walk.state, 'visitLimit');
  assert.deepEqual(walk.history.at(-1), { stage: 'fix', visit: 3 });
  assert.equal(walk.history.filter(v => v.stage === 'test').length, 3);
  assert.equal(walk.blocked, 'test');
  graph.retry_policy.max_total_transitions = 6;
  const limited = simulate(graph, outcomes);
  assert.equal(limited.state, 'transitionLimit');
  assert.equal(limited.history.length, 7);
  assert.deepEqual(limited.history.at(-1), { stage: 'test', visit: 2 });
  const abandoned = simulate(graph, [...toTest, 'failed', 'abandon', 'completed']);
  assert.equal(abandoned.state, 'abandoned');
  assert.equal(abandoned.history.length, 7);
  assert.equal(simulate(graph, ['start', 'unknown']).state, 'unknown');
  assert.equal(simulate(graph, ['constructor']).state, 'unknown');
});

test('AG-218 · distinguish an isolated node, a dead end and a closed loop from a bounded return', () => {
  const graph = seed();
  stage(graph, 'test').transitions.failed = 'dev';
  assert.deepEqual(graphIssues(graph), []);
  stage(graph, 'test').transitions = { failed: 'fix' };
  const broken = graphIssues(graph);
  assert.ok(broken.some(issue => issue.code === 'noCompletion'));
  assert.ok(broken.some(issue => issue.code === 'unreachable' && issue.stage === 'review'));
  assert.ok(!broken.some(issue => issue.code === 'noEnd' && issue.stage === 'test'));
  delete stage(graph, 'fix').transitions.abandon;
  const closed = graphIssues(graph);
  for (const id of ['dev', 'test', 'fix']) {
    assert.ok(closed.some(issue => issue.code === 'noEnd' && issue.stage === id));
  }
  assert.equal(simulate(graph, toTest).state, 'invalid');
  stage(graph, 'test').transitions = {};
  assert.ok(graphIssues(graph).some(issue => issue.code === 'noExit' && issue.stage === 'test'));
});

test('REQ-GRAPH-004 · require valid endpoints, unique IDs, a nonterminal start and finite limits', () => {
  for (const [code, change] of [
    ['start', g => { g.start = 'missing'; }],
    ['start', g => { g.start = 'done'; }],
    ['duplicateStage', g => { g.stages.push(g.stages[0]); }],
    ['duplicateExit', g => { stage(g, 'fix').transitions.Completed = 'test'; }],
    ['endpoint', g => { stage(g, 'test').transitions.passed = 'missing'; }],
    ['terminal', g => { stage(g, 'done').transitions = { restart: 'spec' }; }],
    ['terminal', g => { delete stage(g, 'abandoned').resolution; }],
    ['limits', g => { delete g.retry_policy; }],
    ['limits', g => { g.retry_policy.max_attempts_per_stage = 0; }],
    ['limits', g => { g.retry_policy.max_total_transitions = Number.MAX_SAFE_INTEGER + 1; }]
  ]) {
    const graph = seed();
    change(graph);
    assert.ok(graphIssues(graph).some(issue => issue.code === code), code);
    assert.equal(simulate(graph, []).state, 'invalid');
  }
});
