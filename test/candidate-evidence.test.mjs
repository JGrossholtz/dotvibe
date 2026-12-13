import assert from 'node:assert/strict';
import test from 'node:test';
import { hash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { isolated } from './transition.mjs';
import { integrationLab } from './integration.mjs';
import { changeTicket, linkSpec } from './pins.mjs';

async function additionalTest(t) {
  const lab = await integrationLab(t);
  const check = 'MT-PAPER-001';
  const spec = linkSpec(lab);
  const directory = join(lab.knowledge, 'tests', 'manual');
  mkdirSync(directory, { recursive: true });
  const doc = join(directory, check + '.yaml');
  const definition = { id: check, kind: 'manual', title: 'Paper', revision: 1, requirements: ['REQ-PAPER-001'],
    steps: ['Measure the paper margin.'], expected: 'Margins meet the minimum.' };
  writeFileSync(doc, stringify(definition));
  changeTicket(lab, { tests: [check] });
  const candidate = lab.commit();
  lab.pass();
  const result = (run, verdict) => {
    const args = [check, '--ticket', lab.id, '--run', run];
    const draft = lab.invoke(['test', 'prepare', ...args]);
    assert.equal(draft.source_commit, candidate);
    const dir = join(lab.home, 'runs', run);
    const content = 'Synthetic measurement';
    writeFileSync(join(dir, 'proof.txt'), content);
    writeFileSync(join(dir, 'result.yaml'), stringify({ ...draft, result: verdict, finished_at_utc: new Date().toISOString(),
      observations: [{ expected: 'At least 20 mm', actual: verdict === 'PASS' ? '22 mm' : '14 mm', evidence_ids: [run] }],
      evidence: [{ id: run, file: 'proof.txt', size: content.length, sha256: hash('sha256', content),
        expires_at: new Date(Date.now() + 86400000).toISOString() }] }));
    return lab.invoke(['test', 'record', ...args]);
  };
  return { ...lab, spec, check, result, candidate, doc, definition };
}

test('DV-249 · record additional ticket checks on the worktree and compare only current receipts', isolated, async t => {
  const lab = await additionalTest(t);
  assert.ok(lab.history().integration.blockers.includes('additionalTests'));
  lab.result('below-minimum', 'FAIL');
  assert.ok(lab.history().integration.blockers.includes('additionalTests'));
  const current = lab.result('corrected-measurement', 'PASS');
  const approvedInputs = lab.history().integration;
  assert.equal(approvedInputs.state, 'review');
  assert.deepEqual(approvedInputs.tests, [{ test: lab.check, run: current.run_id, sha256: current.receipt_digest }]);
  assert.equal(current.source_commit, lab.candidate);
  assert.notEqual(current.source_commit, lab.git('rev-parse', 'HEAD'));
  writeFileSync(join(lab.home, 'runs', current.run_id, 'proof.txt'), 'replaced');
  assert.ok(lab.history().integration.blockers.includes('additionalTests'));
  assert.equal(lab.tip(), lab.base);
});

test('DV-249 · a new linked test revision or unverified case invalidates the evidence', isolated, async t => {
  const lab = await additionalTest(t);
  lab.result('measurement', 'PASS');
  assert.equal(lab.history().integration.state, 'review');
  writeFileSync(lab.doc, stringify({ ...lab.definition, revision: 2 }));
  assert.ok(lab.history().integration.blockers.includes('additionalTests'));
  changeTicket(lab, { agentic_tests: ['AG-MISSING'] });
  assert.equal(lab.history().integration.state, 'blocked');
  assert.equal(lab.tip(), lab.base);
});
