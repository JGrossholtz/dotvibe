import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { codexProgram } from '../dist/packages/core/codex-process.js';
import { startCodex } from '../dist/packages/core/codex.js';
import { sampleRunner } from './workflow-runner.mjs';

for (const mode of ['normal', 'broken', 'unexpected', 'extra']) {
  test('DV-288 · accept only the selected role contract with ' + mode + ' output', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'dotvibe-contract-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const repo = join(dir, 'project'), home = join(dir, 'worker'), knowledge = join(repo, '.vibe');
    mkdirSync(home);
    mkdirSync(knowledge, { recursive: true });
    const model = 'gpt-6.3-astra';
    const settings = { executable: sampleRunner(dir, mode), enabled: true, models: [model] };
    writeFileSync(join(home, 'worker.yaml'), stringify({ runners: { codex: settings } }));
    const program = codexProgram({ repo, knowledge }, home, model, true);
    const result = await startCodex({
      program, model, instructions: 'Return a short question.', input: JSON.stringify({ stage: 'spec' }),
      contract: { actions: ['question', 'propose'], fields: ['paper', 'area'] }, session: { verify() {} }
    }, () => {}).done;
    if (mode === 'normal') {
      assert.equal(result.status, 'completed');
      assert.deepEqual(result.output.fields, { action: 'question', message: 'What should the new option do?', paper: '', area: '' });
    } else {
      assert.equal(result.status, 'failed');
      assert.equal(result.reason, 'invalidCompletion');
      assert.equal(result.output, undefined);
    }
  });
}

test('DV-288 · each author knows the machine limits before using a turn', async () => {
  const { instructions, roles } = await import('../dist/packages/core/print/roles.js');
  const limits = { analyst: 1600, designer: 500, 'test-author': 12000, developer: 12000 };
  for (const [author, max] of Object.entries(limits)) {
    assert.ok(instructions(author).includes(String(max)), author);
    assert.ok(instructions(author).includes('1500'), author);
    assert.ok(roles[author].fields.length > 0);
  }
  assert.ok(instructions('developer').includes('Only for correct_tests'));
});
