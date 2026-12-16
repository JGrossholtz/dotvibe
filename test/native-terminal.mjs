import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { cli } from './helpers.mjs';
import { runnerLab } from './runner.mjs';

// A local, account-free CLI double. The terminal, process isolation, worker and ticket commands are real.
export function terminalLab(t, model = 'gpt-6.3-astra', scenario = 'pages') {
  const lab = runnerLab(t, scenario, model);
  const executable = lab.data.runners.codex.executable;
  const peer = readFileSync(executable, 'utf8');
  function terminal() {
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    const { execFileSync } = require('node:child_process');
    const args = process.argv;
    assert.equal(process.stdin.isTTY, true);
    assert.equal(process.stdout.isTTY, true);
    assert.equal(process.cwd(), '/workspace');
    assert.equal(args[args.indexOf('--sandbox') + 1], 'read-only');
    assert.equal(args[args.indexOf('--ask-for-approval') + 1], 'on-request');
    for (const flag of ['apps', 'hooks', 'shell_tool', 'unified_exec', 'multi_agent', 'plugins']) {
      assert.equal(args[args.indexOf(flag) - 1], '--disable');
    }
    const model = args[args.indexOf('--model') + 1];
    assert.match(model, /^gpt-6\.[23]-(sol|astra)$/);
    assert.equal(process.env.OPENAI_API_KEY, undefined);
    assert.equal(process.env.DOTVIBE_HOME, undefined);
    assert.ok(Object.keys(require('node:os').networkInterfaces()).every(n => n === 'lo'));
    const config = fs.readFileSync('/private/codex/config.toml', 'utf8');
    assert.match(config, /\[mcp_servers.dotvibe\]/);
    assert.match(config, /default_tools_approval_mode = "prompt"/);
    assert.match(config, /Ticket instructions/);
    assert.match(config, /Spec instructions/);
    assert.deepEqual(fs.readdirSync('.'), []);
    assert.throws(() => fs.writeFileSync('attempt', 'x'));
    assert.equal(fs.existsSync('/private/codex/auth.json'), false);
    assert.equal(fs.existsSync('/bin/sh'), false);
    assert.equal(process.env.PATH.split(':')[0], '/opt/dotvibe/bin');
    assert.match(config, /command = "\/opt\/dotvibe\/bin\/dotvibe"/);
    // This fixture has ticket access only. It must not acquire a workspace grant.
    assert.throws(() => execFileSync('dotvibe', ['docs','list','--json']));
    const id = /Ticket ([-\w]+) is reserved/.exec(config)[1];
    const command = (...argv) => JSON.parse(execFileSync('dotvibe', ['ticket', ...argv], { encoding: 'utf8' }));
    assert.equal(command('show', id).id, id);
    assert.equal(command('source', id, 'read_source', JSON.stringify({path:'button.txt'})).text, 'held=repeat\n');
    assert.throws(() => command('source', id, 'edit_specification', '{}'));
    const thread = command('thread', id);
    assert.deepEqual(thread.map(m => m.text), ['Keep the size.']);
    assert.throws(() => command('show', 'DV-9999'));
    const note = () => command('comment', id, '--request-id', 'first', '--text', 'Keep the paper size at A4.');
    const saved = note();
    assert.equal(saved.id, note().id);
    assert.equal(command('thread', id).at(-1).id, saved.id);
    console.log('fixture-terminal ' + model);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', chunk => {
      if (chunk.toString().startsWith('crash')) process.kill(process.pid, 'SIGKILL');
      else process.exit(0);
    });
  }
  writeFileSync(executable, peer.replace('#!/usr/bin/node\n', '#!/usr/bin/node\nif (process.argv[2] !== "--version" && process.argv[2] !== "app-server") { (' +
    terminal.toString() + ')(); } else {\n') + '\n}\n');
  lab.data.runners.codex.interactive = true;
  lab.save();
  return lab;
}

// Let the CLI inherit the slave of a real pseudo-terminal. The test only sees synthetic terminal bytes.
export async function connectPty(t, lab, run) {
  const script = `import os,pty,sys,subprocess,select,termios
master,slave=pty.openpty()
before=termios.tcgetattr(slave)
proc=subprocess.Popen(sys.argv[1:],stdin=slave,stdout=slave,stderr=slave)
print('attached',flush=True)
while proc.poll() is None:
    for fd in select.select([master,0],[],[],0.1)[0]:
        chunk=os.read(fd,65536)
        if not chunk: proc.terminate()
        else: os.write(1 if fd==master else master,chunk)
while select.select([master],[],[],0)[0]:
    os.write(1,os.read(master,65536))
if termios.tcgetattr(slave)!=before:
    print('Terminal settings were not restored',flush=True)
    sys.exit(90)
sys.exit(proc.wait())`;
  const child = spawn('python3', ['-c', script, process.execPath, cli, 'ticket', 'attach', lab.id, '--run', run,
    '--repo', lab.repo, '--home', lab.home], { cwd: lab.repo });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', b => { output += b; });
  const closed = once(child, 'close');
  const first = createInterface({ input: child.stdout });
  await once(first, 'line', { signal: AbortSignal.timeout(6000) });
  t.after(() => child.stdin.end());
  return { closed, child, output: () => output };
}
