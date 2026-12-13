import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { connectViewer } from './conversation.mjs';
import { repository, size, traceLab } from './trace.mjs';

test('REQ-TRC-002 · authenticated links and commit details have the same scope as the offline CLI', async t => {
  const lab = traceLab(t);
  const { parent, early, oid, home, git } = lab;
  const before = git('status', '--porcelain', '-uall');
  const daemon = await lab.start(['--offline']);
  const view = await connectViewer(lab, daemon);
  const links = '/v1/links/' + parent;
  const commit = '/v1/commits/' + repository + '/' + oid;
  for (const route of ['/v1/trace', links, commit]) {
    assert.equal((await fetch(daemon.status.url + route)).status, 403);
    assert.equal((await view(route, { method: 'POST' })).status, 404);
  }
  const index = await view('/v1/trace');
  assert.equal(index.status, 200);
  assert.deepEqual(await index.json(), lab.trace(['index']));
  assert.deepEqual(await (await view(links)).json(), lab.links(parent));
  assert.deepEqual(await (await view(links + '?scope=subtree')).json(), lab.links(parent, true));
  assert.deepEqual(await (await view('/v1/links/' + size)).json(), lab.links(size));
  assert.deepEqual(await (await view(commit)).json(), lab.details());
  assert.equal((await view(links + '?scope=all')).status, 404);
  assert.equal((await view('/v1/links/none')).status, 404);
  assert.equal((await view(commit.slice(0, -2))).status, 400);
  assert.equal((await view('/v1/commits/other/' + oid)).status, 400);

  // Simulate a competing CLI rebuild. Local decisions must still be readable while SQLite waits.
  const db = new DatabaseSync(join(home, 'trace.sqlite'));
  db.exec('BEGIN IMMEDIATE');
  const waiting = view('/v1/links/' + early);
  try {
    await new Promise(resolve => setTimeout(resolve, 350));
    const status = await view('/v1/status', { signal: AbortSignal.timeout(1500) });
    assert.equal(status.status, 200);
  } finally { db.close(); }
  assert.equal((await waiting).status, 200);
  assert.equal(git('status', '--porcelain', '-uall'), before);
});
