import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { changeTicket } from './pins.mjs';

export const first = 'VER-A', second = 'VER-B';

export function releaseLab(t) {
  const lab = workerFixture(t);
  const path = (...parts) => join(lab.knowledge, ...parts);
  const read = file => parse(readFileSync(path(file), 'utf8'));
  const save = (file, value) => {
    mkdirSync(path(file, '..'), { recursive: true });
    writeFileSync(path(file), stringify(value));
  };
  const create = (title, priority = 'P2') => lab.invoke(['ticket', 'create', '--type', 'feature',
    '--title', title, '--priority', priority, '--branch', 'main', '--target-version', first]);
  const epic = create('Export reports'), parent = epic.id;
  const prerequisite = create('Paper settings', 'P1'), dependent = create('Print report');
  const edit = (id, fields) => changeTicket({ ticket: path('tickets', id, 'ticket.md') }, fields);
  edit(parent, { kind: 'epic', execution: 'track', children: [prerequisite.id, dependent.id] });
  edit(prerequisite.id, { parent, source: { ...prerequisite.source, pull_request: 17 } });
  edit(dependent.id, { parent, depends_on: [prerequisite.id] });
  const seed = () => {
    for (const [id, name] of [[first, '2.1'], [second, '2.2']]) {
      save('releases/' + id + '.yaml', { schema_version: 1, id, name, state: 'planned', objective: 'Print' });
    }
    save('planning/backlog.yaml', { schema_version: 1, revision: 1, version_order: [first, second, null],
      immediate: [], ranks: { [parent]: 100, [prerequisite.id]: 200, [dependent.id]: 300 } });
  };
  return { ...lab, path, read, save, edit, seed, parent, early: prerequisite.id, late: dependent.id };
}

export async function planClient(daemon) {
  async function get() {
    const response = await daemon.request('/v1/backlog');
    assert.equal(response.status, 200);
    return response.json();
  }
  async function post(plan, body, status = 200, key = randomUUID()) {
    const response = await daemon.request('/v1/backlog', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + plan.revision + '"',
        'Idempotency-Key': key }, body: JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  }
  return { get, post };
}
