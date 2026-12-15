import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readlinkSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Workspace } from './worktrees.js';

const hash = () => createHash('sha256');

function inspect(root: string, name: string, buffer: Buffer) {
  let path = root;
  const parts = name.split('/');
  for (const [index, part] of parts.entries()) {
    if (!part || part === '..' || part === '.' || part.includes('\ufffd')) throw new Problem('unverifiedFiles');
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false, bigint: true });
    if (!stat) return 'missing';
    if (index + 1 < parts.length) {
      if (!stat.isDirectory()) throw new Problem('unverifiedFiles');
      continue;
    }
    if (stat.isSymbolicLink()) return ['link', hash().update(readlinkSync(path, 'buffer')).digest('hex')];
    if (!stat.isFile()) throw new Problem('unverifiedFiles');
    const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const digest = hash();
      for (;;) {
        const count = readSync(fd, buffer);
        if (!count) break;
        digest.update(buffer.subarray(0, count));
      }
      const after = fstatSync(fd, { bigint: true });
      if (after.dev !== stat.dev || after.ino !== stat.ino || after.ctimeNs !== stat.ctimeNs
          || after.size !== stat.size) throw new Problem('unverifiedFiles');
      return [Number(stat.mode), digest.digest('hex')];
    } finally {
      closeSync(fd);
    }
  }
}

function files(root: string, tracked: boolean, buffer: Buffer, codeOnly = false) {
  const args = tracked ? ['--stage'] : ['--others', '--exclude-standard'];
  const listing = git(root, ['ls-files', '-z', ...args]);
  if (listing === null || (listing && !listing.endsWith('\0'))) throw new Problem('unverifiedFiles');
  const digest = hash();
  for (const entry of listing.split('\0')) {
    if (!entry) continue;
    if (tracked && !/^(?:100644|100755|120000|160000) [0-9a-f]+ 0\t/.test(entry)) throw new Problem('unverifiedFiles');
    const name = tracked ? entry.slice(entry.indexOf('\t') + 1) : entry;
    if (codeOnly && name.startsWith('.vibe/')) continue;
    if (tracked && entry.startsWith('160000 ')) {
      const dir = join(root, name);
      const stat = lstatSync(dir, { throwIfNoEntry: false });
      if (stat && (!stat.isDirectory() || (readdirSync(dir).length &&
          (!lstatSync(join(dir, '.git'), { throwIfNoEntry: false }) || git(dir, ['rev-parse', 'HEAD']) !== entry.split(' ')[1]
          || git(dir, ['status', '--porcelain', '--untracked-files=all'], {}) !== '')))) throw new Problem('unverifiedFiles');
      digest.update(JSON.stringify([entry, 'gitlink']));
    } else digest.update(JSON.stringify([entry, inspect(root, name, buffer)]));
  }
  return digest.digest('hex');
}

// Test receipts live in knowledge. Recording a second result must not alter the code fingerprint.
export function codeFingerprint(root: string) {
  const buffer = Buffer.alloc(65536);
  return hash().update(files(root, true, buffer, true)).update(files(root, false, buffer, true)).digest('hex');
}

// Read the index and actual bytes independently. Git status can hide edits in assume-unchanged files.
export function fingerprint({ path, base }: Workspace) {
  const candidate = git(path, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (!candidate) throw new Problem('unverifiedFiles');
  const buffer = Buffer.alloc(65536);
  const tracked = files(path, true, buffer);
  const untracked = files(path, false, buffer);
  if (git(path, ['rev-parse', 'HEAD']) !== candidate) throw new Problem('unverifiedFiles');
  return { base, candidate, tracked, untracked };
}
