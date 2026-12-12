import test from 'node:test';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { closed, groups, initial, lookup, mutate, nextReady, visible } from './model.mjs';
import { server } from './start.mjs';

function apply(model, op, id, value) {
  return mutate(model, { op, id, value, version: model.version }).model;
}
function ids(model, name) {
  return groups(model).find(([key]) => key === name)[1].map(t => t.id);
}

test('Immediate preserves base priority, version, position, and prerequisites', () => {
  const model = initial();
  assert.deepEqual(groups(model).map(([name]) => name), ['Immediate', '2.1', '2.2', 'Unscheduled']);
  assert.deepEqual(ids(model, 'Immediate'), ['DV-057', 'DV-054']);
  assert.equal(nextReady(model).id, 'DV-054');
  const moved = apply(model, 'urgent', 'DV-053');
  assert.deepEqual(ids(moved, '2.1'), ['DV-051', 'DV-052']);
  assert.deepEqual(ids(moved, 'Immediate'), ['DV-057', 'DV-054', 'DV-053']);
  const restored = apply(moved, 'urgent', 'DV-053');
  assert.deepEqual(ids(restored, '2.1'), ids(model, '2.1'));
  assert.equal(lookup(restored, 'DV-053').priority, 'P2');
  assert.equal(lookup(restored, 'DV-053').release, '2.1');
});

test('moving groups and tickets updates the suggested next eligible ticket', () => {
  let model = apply(initial(), 'urgent', 'DV-054');
  assert.equal(nextReady(model).id, 'DV-051');
  model = apply(model, 'group', '2.2', -1);
  assert.equal(nextReady(model).id, 'DV-054');
  model = apply(model, 'move', 'DV-055', 'DV-054');
  assert.equal(nextReady(model).id, 'DV-055');
  model = apply(model, 'assign', 'DV-055', 'Unassigned');
  assert.equal(nextReady(model).id, 'DV-054');
  assert.throws(() => apply(model, 'move', 'DV-054', 'DV-051'), /Invalid/);
  assert.throws(() => apply(model, 'group', '2.2', -1), /Invalid/);
});

test('My tickets, version, and prototype filters do not change the team queue', () => {
  const model = apply(initial(), 'release', 'DV-057', '2.2');
  const mine = model.tickets.filter(t => visible(t, { mine: true, release: '2.2' }));
  assert.deepEqual(mine.map(t => t.id), ['DV-055', 'DV-057']);
  assert.equal(model.tickets.filter(t => visible(t, { proto: true })).length, 0);
  assert.equal(nextReady(model).id, 'DV-054');
  const released = apply(model, 'urgent', 'DV-057');
  assert.equal(ids(released, '2.2').at(-1), 'DV-057');
  assert.throws(() => apply(model, 'release', 'DV-051', 'unknown'), /Invalid/);
  assert.throws(() => apply(model, 'draft', 'DV-051', 'Not a prototype'), /Invalid/);
});

test('invalid creation requests cannot start a worktree', () => {
  const m = initial();
  const git = { start() { assert.fail('Unexpected worktree creation'); } };
  const request = { op: 'create', version: 0, title: 'Try a new interval', value: 'Unscheduled' };
  for (const invalid of [{ version: 1 }, { title: '' }, { title: 'x'.repeat(121) }, { value: 'X' }]) {
    assert.throws(() => mutate(m, { ...request, ...invalid }, git), /backlog changed|missing or too long|Invalid value/);
  }
  assert.deepEqual(m, initial());
});

// All writes, including the Git worktree, stay inside a fresh temporary directory.
test('HTTP API: create and draft, abandon and reopen, reject stale reviews, integrate locally', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dotvibe HTTP '));
  let lab;
  async function stop() {
    if (lab?.srv.listening) await new Promise(resolve => lab.srv.close(resolve));
  }
  t.after(async () => { await stop(); rmSync(root, { recursive: true, force: true }); });
  lab = await server(root);
  async function post(data, expected = 200, headers = {}) {
    const res = await fetch(lab.origin + '/api', {
      method: 'POST', body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', 'X-Dotvibe': lab.token, ...headers }
    });
    const body = await res.json();
    assert.equal(res.status, expected, body.error);
    return body;
  }
  const html = await (await fetch(lab.origin + '/')).text();
  assert.match(html, /lang="en-US"/);
  assert.match(html, /My tickets/);
  assert.ok(html.includes('const liveToken="' + lab.token + '";'));
  await post({ op: 'state' }, 403, { 'X-Dotvibe': 'wrong' });
  await post({ op: 'state' }, 403, { Origin: 'https://other.invalid' });
  const start = await post({ op: 'state' });
  assert.equal(start.model.version, 0);
  const request = { op: 'create', title: 'Try a 25 ms interval', value: 'Unscheduled', version: 0 };
  const created = await post(request);
  const id = created.selected, path = created.info.path, settings = join(path, 'settings.txt');
  assert.equal(id, 'DV-059');
  assert.ok(existsSync(settings));
  assert.equal(lookup(created.model, id).stage, 'trial');
  assert.match((await post(request, 409)).error, /backlog changed/);
  assert.equal((await post({ op: 'state' })).model.tickets.length, start.model.tickets.length + 1);
  const draft = 'The button should ignore repeated input for 25 ms.';
  await post({ op: 'draft', id, version: 1, value: draft });
  writeFileSync(settings, 'button_debounce_ms=25\n');
  const abandoned = await post({ op: 'abandon', id, version: 2, value: 'Check the hardware first.' });
  assert.equal(closed(lookup(abandoned.model, id)), true);
  assert.equal(lookup(abandoned.model, id).draft, draft);
  assert.equal(abandoned.info.dirty, true);
  await stop();
  lab = await server(root);
  const reopened = await post({ op: 'reopen', id, version: 3 });
  assert.equal(reopened.info.path, path);
  assert.equal(lookup(reopened.model, id).draft, draft);
  assert.equal(readFileSync(settings, 'utf8'), 'button_debounce_ms=25\n');
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))),
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: '' };
  execFileSync('git', ['commit', '-am', 'Test button debounce', '-m', 'Ticket: ' + id], { cwd: path, env });
  const status = await post({ op: 'status', id });
  assert.equal(status.commits, 1);
  assert.equal(status.changed, true);
  assert.equal(status.dirty, false);
  assert.match(status.diff, /\+button_debounce_ms=25/);
  const command = { op: 'integrate', id, version: 4, head: status.head, value: 'Bench test passed.' };
  assert.match((await post({ ...command, head: status.base }, 409)).error, /revision/);
  assert.equal(readFileSync(join(lab.repo, 'settings.txt'), 'utf8'), 'button_debounce_ms=40\n');
  const integrated = await post(command);
  assert.equal(readFileSync(join(lab.repo, 'settings.txt'), 'utf8'), 'button_debounce_ms=25\n');
  const done = lookup(integrated.model, id);
  assert.equal(done.stage, 'integrated');
  assert.equal(done.integratedHead, status.head);
  assert.equal(done.draft, draft);
  assert.equal(done.note, command.value);
  assert.deepEqual(done.log.map(e => e.op), ['create', 'draft', 'abandon', 'reopen', 'integrate']);
  assert.equal(integrated.model.version, 5);
  assert.match((await post(command, 409)).error, /backlog changed/);
  assert.equal((await post({ op: 'status', id })).changed, false);
});

// Exercise the bundled event handlers and markup. This does not test browser layout.
test('offline preview: filters, prototype actions, draft retention, and HTML escaping', async () => {
  const page = readFileSync(new URL('./backlog.html', import.meta.url), 'utf8');
  const js = page.split('<script>')[1].split('</script>')[0];
  const handlers = {};
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', textContent: '', open: false,
      showModal() { this.open = true; }, close() { this.open = false; } });
    return elements.get(id);
  }
  const document = { querySelector: el, addEventListener(type, cb) { handlers[type] = cb; } };
  runInNewContext(js, { document, innerWidth: 1200, setTimeout() {}, clearTimeout() {} });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  const view = () => el('#view').innerHTML;
  async function click(action, id = '') {
    assert.ok(view().includes('data-action="' + action + '"'), 'Missing action: ' + action);
    await handlers.click({ target: { closest() { return { dataset: { action, id } }; } } });
    await flush();
  }
  async function submit(action, value) {
    await click(action);
    assert.ok(el('#modal').open);
    el('#input').value = value;
    el('#command').onsubmit({ preventDefault() {} });
    await flush();
    assert.equal(el('#modal').open, false, el('#modalerr').textContent);
  }
  assert.equal(el('#flag').textContent, 'Offline simulation');
  assert.match(view(), /Immediate/);
  assert.match(view(), /Unscheduled/);
  await click('mine');
  assert.match(view(), /My tickets · Julien · 5 shown/);
  assert.ok(!view().includes('data-ticket="DV-054"'));
  await click('mine');
  el('#title').value = 'Test <b>debounce</b>';
  await submit('new', 'Unscheduled');
  assert.match(view(), /Test &lt;b&gt;debounce&lt;\/b&gt;/);
  assert.match(view(), /Manual prototype/);
  await submit('draft', 'Draft <spec>');
  await submit('abandon', 'Revisit after bench tests.');
  assert.match(view(), /Revisit after bench tests/);
  await click('reopen');
  assert.match(view(), /Draft &lt;spec&gt;/);
  await click('simulate');
  assert.match(view(), /button_debounce_ms=25/);
  await submit('integrate', 'Reviewed.');
  assert.match(view(), /Integrated/);
  assert.match(el('#toast').textContent, /Integration simulated/);
});
