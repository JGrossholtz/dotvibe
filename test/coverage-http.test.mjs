import assert from 'node:assert/strict';
import test from 'node:test';
import { connectViewer } from './conversation.mjs';
import { coverageLab, release, unit } from './coverage.mjs';
import { size } from './trace.mjs';

test('IF-05 · protected local reads disclose the compact result and original procedure only', async t => {
  const lab = coverageLab(t);
  const run = 'metric-one';
  const recorded = lab.check(unit, run, 'PASS');
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const route = '/v1/coverage?requirement=' + size + '&release=' + release;
  const procedure = '/v1/tests/' + unit;
  for (const address of [route, procedure, procedure + '?run=' + run]) {
    assert.equal((await fetch(daemon.status.url + address)).status, 403);
    assert.equal((await request(address, { method: 'POST' })).status, 404);
  }
  const response = await request(route);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), lab.matrix(['--requirement', size, '--target-version', release]));
  assert.deepEqual(await (await request(procedure)).json(), lab.inspect(unit));
  const result = await (await request(procedure + '?run=' + run)).json();
  assert.deepEqual(result, recorded);
  assert.ok(!JSON.stringify(result).includes('Private observation.'));
  assert.equal((await request('/v1/coverage?approve=true')).status, 404);
  assert.equal((await request('/v1/tests/UNKNOWN')).status, 404);
  assert.equal((await request(procedure + '?run=missing')).status, 404);
  assert.equal((await request('/v1/coverage?release=VER-A&release=VER-B')).status, 404);
  lab.invoke(['stop']);
  await daemon.closed;
});
