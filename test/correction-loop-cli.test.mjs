import assert from 'node:assert/strict';
import test from 'node:test';
import { cli, command } from './helpers.mjs';
import { correctionLoop } from './correction-loop.mjs';
import { isolated, transitionLab } from './transition.mjs';

function output(lab, action) {
  return command(lab.repo, process.execPath, [cli, 'ticket', action, lab.id, '--home', lab.home]).stdout;
}

test('DV-250 · print each command once with its own tested visit and result', isolated, async t => {
  const { lab, visits, failed, old, corrected } = await correctionLoop(t);
  lab.propose('failed', failed.run_id);
  const history = output(lab, 'transitions');
  const results = history.split('\n').filter(line => line.includes('./verify.mjs'));
  assert.equal(results.length, 2);
  for (const [index, sha, visit, result, code] of [[0, old, visits[0], 'FAIL', 7], [1, corrected, visits[2], 'PASS', 0]]) {
    assert.ok(results[index].includes(sha));
    assert.ok(results[index].includes(visit));
    assert.ok(results[index].includes(result + ' · Exit code ' + code));
    assert.match(results[index], /node --permission .*\.\/verify\.mjs/);
  }
  assert.ok(!history.includes(lab.workspace.path));
  assert.ok(!history.includes(failed.revision));
});

test('REQ-TRC-004 · show the reviewed invocation before requesting an execution grant', isolated, async t => {
  const lab = await transitionLab(t);
  const preview = lab.invoke(['ticket', 'run', lab.id]);
  assert.ok(output(lab, 'run').includes(preview.command.join(' ')));
  assert.equal(lab.history().check, null);
});
