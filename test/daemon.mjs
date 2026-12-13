import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { cli, command, fixture } from './helpers.mjs';

export function workerFixture(t) {
  const { root, repo, git } = fixture(t);
  const home = join(root, 'worker');
  const client = clientForProject(t, repo, home);
  const init = client.invoke(['init', '--apply']);
  return { root, repo, home, git, knowledge: join(repo, '.vibe'), init, ...client };
}

export function clientForProject(t, repo, home) {
  const args = ['--home', home, '--repo', repo, '--json'];
  function invoke(input, expected = 0) {
    const p = command(repo, process.execPath, [cli, ...input, ...args], expected);
    return JSON.parse(p.stdout || p.stderr.split('\n').find(line => line.startsWith('{')));
  }
  const descriptor = join(home, 'runtime', 'daemon.json');
  async function start(options = [], env = process.env) {
    const child = spawn(process.execPath, [cli, 'start', ...options, ...args], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
    const output = createInterface({ input: child.stdout });
    let errors = '';
    child.stderr.on('data', data => { errors += data; });
    const closed = once(child, 'close');
    const line = await Promise.race([
      once(output, 'line', { signal: AbortSignal.timeout(15000) }).then(([value]) => value),
      closed.then(() => { throw new Error('Daemon exited before listening. ' + errors); })
    ]);
    const status = JSON.parse(line);
    const { token } = JSON.parse(readFileSync(descriptor, 'utf8'));
    const request = (path, options = {}) => fetch(status.url + path, {
      signal: AbortSignal.timeout(5000), ...options, headers: { authorization: 'Bearer ' + token, ...options.headers }
    });
    return { child, closed, status, token, request };
  }
  return { invoke, start, descriptor };
}
