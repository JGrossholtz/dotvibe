import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workerFixture } from './daemon.mjs';

test('DV-327 · project initialization installs the product analyst and clarification policy', t => {
  const { knowledge } = workerFixture(t);
  const markdown = readFileSync(join(knowledge, 'agents/spec.agent.md'), 'utf8');
  assert.equal(markdown, readFileSync('.vibe/agents/spec.agent.md', 'utf8'));
  for (const phrase of ['Product Manager', 'underlying need', 'Impact analysis', 'mockups', 'Bug reports',
    'regression', 'Clarification loop', 'Never approve your own proposal']) assert.ok(markdown.includes(phrase), phrase);
});

test('DV-328 · installed analyst asks for useful, testable outcomes without a story format', t => {
  const { knowledge } = workerFixture(t);
  const policy = readFileSync(join(knowledge, 'agents/spec.agent.md'), 'utf8');
  assert.match(policy, /each non-bug ticket[^.]*who benefits/i);
  assert.match(policy, /independently usable and testable/i);
  assert.match(policy, /action and (?:the )?observable result/i);
  assert.match(policy, /user story format is optional/i);
  assert.match(policy, /bugs[^.]*regression check/i);
});
