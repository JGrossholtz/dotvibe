import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, lstatSync } from 'node:fs';
import { bwrap, policy } from '../dist/packages/core/isolation.js';
import { nativeChannel } from '../dist/packages/core/native-commands.js';
import { isolated } from './transition.mjs';

async function exercise(t) {
  const calls = [];
  const channel = await nativeChannel('DV-7', command => {
    calls.push(command);
    if (command.text === 'error') throw Error('private-error');
    return command.action === 'comment' ? { id: 'msg-7' } : { ticket: 'DV-7' };
  });
  t.after(() => channel.close());
  assert.equal(lstatSync(channel.root).mode & 0o077, 0);
  async function run(argv, status = 0, requests = []) {
    const child = spawn(bwrap, [...policy, '--proc', '/proc', '--dev', '/dev', '--setenv', 'PATH', '/usr/bin',
      ...channel.mounts(3), '--remount-ro', '/', '--chdir', '/workspace', '--', '/usr/bin/dotvibe', ...argv],
    { cwd: '/', env: {}, stdio: ['pipe', 'pipe', 'pipe', 'pipe'] });
    const closed = once(child, 'close');
    let output = '', errors = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { errors += chunk; });
    child.stdio[3].end(channel.client);
    child.stdin.end(requests.map(input => JSON.stringify({ jsonrpc: '2.0', ...input }) + '\n').join(''));
    const [exit] = await closed;
    assert.equal(exit, status, errors + output);
    assert.doesNotMatch(output + errors, /private-error/);
    return output.trim().split('\n').map(s => JSON.parse(s));
  }
  return { channel, calls, run };
}

test('DV-225 · the native CLI can only read its ticket and add one attributed comment', isolated, async t => {
  const { channel, calls, run } = await exercise(t);
  assert.deepEqual(await run(['ticket', 'show', 'DV-7']), [{ ticket: 'DV-7' }]);
  assert.deepEqual(await run(['ticket', 'thread', 'DV-7']), [{ ticket: 'DV-7' }]);
  const note = 'Keep $(printf A4).';
  const send = ['ticket', 'comment', 'DV-7', '--request-id', 'save-7', '--text'];
  assert.deepEqual(await run([...send, note]), [{ id: 'msg-7' }]);
  for (const bad of [['ticket', 'show', 'DV-8'], ['ticket', 'approve', 'DV-7'], ['ticket', 'thread', 'DV-7', '--home', '/'],
    ['ticket', 'complete-stage', 'DV-7'], [...send, ''], [...send, 'sk-12345678abc'], [...send, note, '--author', 'local:owner']]) {
    assert.equal((await run(bad, 1))[0].code, 'invalidRequest');
  }
  assert.deepEqual(calls, [{ action: 'show' }, { action: 'thread' }, { action: 'comment', key: 'save-7', text: note }]);
  assert.equal((await run([...send, 'error'], 1))[0].code, 'nativeCommand');
  await channel.close();
  assert.equal(existsSync(channel.root), false);
});

test('DV-225 · the isolated Codex tool passes separate arguments through the same command boundary', isolated, async t => {
  const { run, calls } = await exercise(t);
  const argv = ['ticket', 'comment', 'DV-7', '--request-id', 'tool-1', '--text', 'Keep the earlier size.'];
  const tool = { method: 'tools/call', params: { name: 'dotvibe', arguments: { argv } } };
  const out = await run(['mcp'], 0, [
    { method: 'initialize', id: 1, params: { protocolVersion: '2025-06-18' } },
    { method: 'notifications/initialized' },
    { method: 'tools/list', id: 2 },
    { ...tool, id: 3 },
    { id: 4, method: 'tools/call', params: { name: 'shell', arguments: { argv } } },
    { id: 5, method: 'tools/call', params: { name: 'dotvibe', arguments: { argv: ['ticket', 'show', 'DV-99'] } } },
    { id: 6, method: 'resources/read' }
  ]);
  assert.deepEqual(out.map(r => r.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(out[0].result.protocolVersion, '2025-06-18');
  assert.deepEqual(out[1].result.tools.map(t => t.name), ['dotvibe']);
  assert.deepEqual(JSON.parse(out[2].result.content[0].text), { id: 'msg-7' });
  assert.equal(out[3].error.code, -32602);
  assert.equal(out[4].result.isError, true);
  assert.equal(out[5].error.code, -32601);
  assert.deepEqual(calls, [{ action: 'comment', key: 'tool-1', text: 'Keep the earlier size.' }]);
});

test('DV-344 · native sessions can request a scoped shell through the worker', isolated, async t => {
  const {calls,run}=await exercise(t);
  await run(['ticket','source','DV-7','workspace_shell',JSON.stringify({command:'git status'})]);
  assert.deepEqual(calls,[{action:'source',tool:'workspace_shell',args:{command:'git status'}}]);
});

test('DV-349 · native documentation queries keep the approved session scope', isolated, async t=>{
  const {calls,run}=await exercise(t);
  await run(['docs','list','--json']);
  await run(['docs','links','REQ-BILL-001']);
  await run(['docs','list','--repo','/'],1);
  assert.deepEqual(calls,[
    {action:'source',tool:'documentation',args:{action:'list'}},
    {action:'source',tool:'documentation',args:{action:'links',id:'REQ-BILL-001'}}
  ]);
});
