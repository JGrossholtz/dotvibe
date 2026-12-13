import test from 'node:test';
import assert from 'node:assert/strict';
import { base, content, leaf, nested, linkRecords, rule, specLab, target } from './specs.mjs';
import { connectViewer } from './conversation.mjs';

test('the authenticated spec API resolves current, historical, comparison and related views', async t => {
  const lab = specLab(t);
  const a = lab.commit();
  const ticket = linkRecords(lab);
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const get = async (path, status = 200) => {
    const response = await request('/v1/specs' + path);
    assert.equal(response.status, status, path);
    return response.json();
  };
  assert.equal((await fetch(daemon.status.url + '/v1/specs')).status, 403);
  assert.deepEqual(await get(''), lab.spec(['list']));
  assert.deepEqual(await get('/' + leaf), lab.spec(['show', leaf]));
  assert.equal((await get('/' + rule)).id, leaf);
  const related = await get('/' + rule + '/related');
  assert.deepEqual(related.tickets.map(x => x.id), [ticket]);
  assert.deepEqual(related.tests.map(x => x.id), ['MT-PAPER-001']);
  assert.deepEqual(await get('/' + base + '/related?scope=subtree'), lab.spec(['related', base, '--subtree']));
  assert.equal((await get('/' + base + '/related')).tickets.length, 0);
  assert.equal((await get('/' + base + '/related?scope=subtree')).tickets[0].id, ticket);
  lab.move();
  const b = lab.commit();
  assert.equal((await get('/' + leaf)).parent, target);
  assert.equal((await get('/' + leaf + '?revision=' + a)).parent, base);
  assert.deepEqual(await get('/' + leaf + '/history'), lab.spec(['history', leaf]));
  assert.deepEqual(await get('/' + leaf + '/compare?from=' + a + '&to=' + b), lab.spec(['compare', leaf, a, b]));
  assert.equal((await get('/' + leaf + '?version=VER-001', 409)).code, 'missingManifest');
  assert.equal((await get('/SPEC-UNKNOWN-001', 404)).code, 'missingSpec');
  for (const suffix of ['?revision=1&revision=2', '?version=R1&revision=1', '/compare?from=1', '?path=foo', '/history?revision=1']) {
    await get('/' + leaf + suffix, 404);
  }
  assert.equal((await request('/v1/specs/' + leaf, { method: 'POST' })).status, 404);
  lab.put(lab.second, leaf, nested, 'Paper setup', content(), 3);
  const error = await get('', 409);
  assert.equal(error.code, 'specCycle');
  assert.ok(error.message.includes(leaf) && error.message.includes(nested));
  assert.equal((await get('/' + leaf + '?revision=' + a)).parent, base);
});
