import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import { Problem } from './errors.js';
import { externalEnv } from './tools.js';

export async function githubRead(resource: string, query: string) {
  try {
    const { stdout } = await promisify(execFile)('gh',
      ['api', '--hostname', 'github.com', '--method', 'GET', resource, '--jq', query],
      { cwd: homedir(), env: externalEnv(), windowsHide: true, timeout: 5000, maxBuffer: 128 * 1024 });
    return JSON.parse(stdout);
  } catch {
    throw new Problem('githubUnavailable');
  }
}

export async function githubUser() {
  const id = await githubRead('user', '.id');
  if (!Number.isSafeInteger(id) || id < 1) throw new Problem('githubUnavailable');
  return 'github:' + id;
}
