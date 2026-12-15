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
