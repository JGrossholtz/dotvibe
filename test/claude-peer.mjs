import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';

export const opus = 'claude-opus-5-5';

// A protocol peer with no credentials, network, persistent home or access to the sample checkout.
function peer(mode) {
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const args = process.argv.slice(2);
  const arg = name => args[args.indexOf(name) + 1];
  const write = data => console.log(JSON.stringify(data));
  assert.equal(process.cwd(), '/workspace');
  if (mode === 'workspace' && args.includes('--print')) {
    assert.match(fs.readFileSync(arg('--system-prompt-file'),'utf8'),/Glob.*Grep.*Read/);
    assert.equal(process.env.PATH.split(':')[0],'/opt/dotvibe/bin');
    const result=require('node:child_process').execFileSync('dotvibe',['docs','list','--json'],{encoding:'utf8'});
    assert.deepEqual(JSON.parse(result).specs,[]);
    assert.equal(fs.readFileSync('test.txt','utf8'),'Fixture');
    assert.throws(()=>fs.writeFileSync('test.txt','changed'));
    const grant=args.find(s=>s.startsWith('Read(//') && s.endsWith('/main/**)'));
    assert.equal(fs.readFileSync(grant.slice(6,-4)+'/HEAD','utf8'),'fixture');
  } else assert.deepEqual(fs.readdirSync('.'), []);
  assert.equal(process.env.HOME, '/private');
  assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
  assert.equal(fs.existsSync('/private/codex/auth.json'), false);
  assert.ok(Object.keys(require('node:os').networkInterfaces()).every(n => n === 'lo'));
  if (args[0] === '--version') {
    console.log('2.1.340 (Claude Code)');
    return;
  }
  const credentials = '/private/.claude/.credentials.json';
  assert.equal(fs.readFileSync(credentials, 'utf8'), 'fixture');
  assert.throws(() => fs.writeFileSync(credentials, 'changed'));
  if (args[0] === 'auth') {
    assert.deepEqual(args, ['auth', 'status', '--json']);
    write({ loggedIn: mode !== 'login', apiProvider: 'firstParty', authMethod: mode === 'api' ? 'api_key' : 'claude.ai' });
    return;
  }
  const model = 'claude-opus-5-5';
  for (const flag of ['--safe-mode', '--disable-slash-commands', '--strict-mcp-config', '--no-session-persistence', '--print']) {
    assert.ok(args.includes(flag));
  }
  for (const flag of ['--resume', '--continue', '--fallback-model', '--max-turns']) assert.ok(!args.includes(flag));
  const catalog = mode === 'catalog';
  if (!catalog) {
    assert.equal(arg('--model'), model);
    assert.equal(arg('--effort'), 'high');
  }
  assert.equal(arg('--tools'), mode === 'workspace' ? 'Read,Glob,Grep' : '');
  assert.equal(arg('--permission-mode'), 'dontAsk');
  assert.equal(arg('--input-format'), 'stream-json');
  assert.equal(arg('--output-format'), 'stream-json');
  assert.deepEqual(JSON.parse(arg('--json-schema')).required, ['action', 'message']);
  if (!catalog) assert.match(fs.readFileSync(arg('--system-prompt-file'), 'utf8'), /Check the label/);
  const session_id = 'private-' + require('node:crypto').randomUUID();
  let started = false;
  const lines = require('node:readline').createInterface({ input: process.stdin });
  lines.on('line', line => {
    const msg = JSON.parse(line);
    if (!started) {
      started = true;
      assert.equal(msg.type, 'control_request');
      assert.deepEqual(msg.request, { subtype: 'initialize' });
      write({ type: 'system', subtype: 'ui_invalidate', session_id });
      write({ type: 'control_response', response: { subtype: 'success', request_id: msg.request_id, response: {
        current_permission_mode: 'dontAsk', models: [{ value: 'opus', resolvedModel: mode === 'missing' ? 'other' : model,
          supportsEffort: true, supportedEffortLevels: mode === 'effort' ? ['low'] : ['low', 'high'] },
          ...(catalog ? [{ value: 'sonnet', resolvedModel: 'claude-sonnet-5-5',
            supportsEffort: true, supportedEffortLevels: ['low', 'medium'] }] : [])]
      } } });
      return;
    }
    assert.ok(!catalog, 'Catalog discovery must send no user input');
    assert.equal(msg.type, 'user');
    assert.equal(msg.message.role, 'user');
    const data = JSON.parse(msg.message.content);
    assert.deepEqual(Object.keys(data).sort(), ['candidate', 'criteria', 'design', 'diff', 'focused', 'source', 'stage', 'stage_prompt', 'tests']);
    assert.equal(data.stage, 'review');
    assert.equal(data.stage_prompt, 'Compare with the approved criteria.');
    assert.equal(data.focused.commit, data.candidate);
    assert.match(data.diff, /Proof/);
    assert.doesNotMatch(msg.message.content, /Internal only|Never send|Limit the new title|Remove the empty string default/);
    write({ type: 'system', subtype: 'init', permissionMode: 'dontAsk', session_id, model, mcp_servers: [],
      tools: mode === 'tools' ? ['Read'] : ['StructuredOutput'] });
    if (mode === 'wait') return setInterval(() => {}, 60000);
    const finding = mode === 'finding' && data.source.includes("tag = ''");
    const verdict = { action: finding ? 'code' : 'approved',
      message: finding ? 'Remove the empty string default.' : 'The approved label is covered.' };
    if (mode === 'secret') verdict.message = session_id;
    if (mode === 'extra') verdict.approval = true;
    if (mode === 'invalid') verdict.action = 'merge';
    write({ type: 'assistant', session_id, message: { id: 'private-response', model: mode === 'wrong' ? 'other' : model,
      content: [{ type: 'tool_use', name: mode === 'tool' ? 'Read' : 'StructuredOutput', input: verdict }] } });
    write({ type: 'result', subtype: 'success', session_id: mode === 'session' ? 'other' : session_id,
      is_error: mode === 'error', modelUsage: { [mode === 'otherUsage' ? 'other' : model]: {} },
      permission_denials: [], structured_output: verdict });
    if (mode === 'nonzero') process.exitCode = 1;
  });
}

export function installPeer(home, mode = 'ok') {
  const path = join(home, 'worker.yaml');
  const settings = parse(readFileSync(path, 'utf8'));
  const directory = join(home, 'providers/claude');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const executable = join(home, 'test-claude');
  writeFileSync(executable, '#!/usr/bin/node\n(' + peer.toString() + ')(' + JSON.stringify(mode) + ')\n', { mode: 0o700 });
  writeFileSync(join(directory, '.credentials.json'), 'fixture', { mode: 0o600 });
  const claude = { enabled: true, executable, models: [opus], allow_network: false, use_cli_login: false };
  writeFileSync(path, stringify({ ...settings, runners: { ...settings.runners, claude } }));
  return executable;
}
