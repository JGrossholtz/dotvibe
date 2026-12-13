import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connectViewer, message } from './conversation.mjs';

export const policy = { kind: 'stage', id: 'fix', mode: 'assisted', agent_id: 'developer', session_policy: 'fresh' };
export const developer = { kind: 'profile', id: 'developer', name: 'Print developer',
  instructions: 'agents/print.agent.md', runner: 'codex', provider: 'openai', model: 'gpt-6.2-sol' };

export function draftFiles(lab) {
  const file = name => join(lab.knowledge, name);
  return {
    file, read: name => readFileSync(file(name), 'utf8'),
    instructions: (text = 'Implement the approved paper layout.\n') => writeFileSync(file(developer.instructions), text)
  };
}

export async function publisher(lab, daemon) {
  const viewer = await connectViewer(lab, daemon);
  const route = '/v1/workflow';
  async function send(path, options, expected = 200, caller = viewer) {
    const response = await caller(route + path, options);
    const value = await response.json();
    assert.equal(response.status, expected, JSON.stringify(value).slice(0, 170));
    return value;
  }
  const current = () => send('');
  const edit = async (input, status) => send('/drafts', message(input, (await current()).revision), status);
  const preview = status => send('/publish', undefined, status);
  const publish = (view, key, status, caller, body = { action: 'publish' }) =>
    send('/publish', message(body, view.revision, key), status, caller);
  return { current, edit, preview, publish, viewer, ...draftFiles(lab) };
}
