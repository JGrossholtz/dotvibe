import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { proposed } from './corrections.mjs';
import { waiting } from './discussion.mjs';

export const utc = (hours, now = Date.now()) => new Date(now + hours * 3600000).toISOString();

export function manifest(lab, entries) {
  const dir = join(lab.knowledge, 'artifacts');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'manifest.yaml');
  writeFileSync(path, stringify({ artifacts: entries }));
  return path;
}

export function evidence(ticket, revision, hours = 12) {
  return {
    id: 'art-proof-51', ticket_id: ticket, purpose: 'awaiting_human_review', access: 'authorized_reviewers',
    storage: 'worker_local', run_id: 'run-check', test_id: 'MT-PRINT-1', worker_id: 'worker-lab',
    name: 'private-test-label', media_type: 'text/plain', sha256: 'a'.repeat(64), size_bytes: 17,
    created_at: utc(-48), expires_at: utc(hours), source_revision: revision
  };
}

export async function decisions(lab) {
  const response = await lab.viewer('/v1/board');
  assert.equal(response.status, 200);
  const { inbox } = await response.json();
  assert.ok(inbox, 'A local reviewer needs a decision inbox');
  return inbox;
}

export async function queueDecisions(t) {
  const { lab, draft, answer } = await proposed(t);
  const create = (title, priority, hours) => {
    const task = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', title, '--priority', priority,
      '--assignee', 'local:developer', '--deadline', utc(hours), '--branch', 'main']);
    lab.invoke(['ticket', 'open', task.id]);
    return task;
  };
  const first = create('Marketing brochures', 'P0', 2);
  const other = create('Invoice layout', 'P1', 18);
  const read = async id => (await lab.viewer('/v1/tickets/' + id + '/messages')).json();
  const discuss = ['ticket', 'discuss', first.id, '--turns', '2'];
  lab.invoke([...discuss, '--authorize', lab.invoke(discuss).revision]);
  const initial = await waiting(() => read(first.id), s => s.pending_question);
  const question = lab.invoke(['ticket', 'question', other.id, '--text', 'Include the account number?']);
  const warning = evidence(lab.id, lab.workspace.base);
  const path = manifest(lab, [warning]);
  return { lab, draft, answer, first, other, read, initial, question, warning, path };
}
