import { randomUUID } from 'node:crypto';
import { lstatSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { extension, inspected, readBounded } from '../../packages/core/attachment-format.js';
import { attachmentRequest } from '../../packages/core/daemon.js';
import { Problem } from '../../packages/core/errors.js';
import { git } from '../../packages/core/git.js';
import type { Project } from '../../packages/core/tickets.js';
import { canonical, contains } from '../../packages/core/worker.js';

type Command = { type: 'add'; file: string; message?: string; sha256?: string; key?: string }
  | { type: 'list' } | { type: 'read'; id: string; output: string };

export async function attachmentCommand(home: string, project: Project, ticket: string, command: Command, offline: boolean) {
  const request = command.type === 'add' ? {
    ...command, key: command.key ?? randomUUID(),
    file: inspected(readBounded(command.file), extension(extname(command.file).slice(1)), command.sha256)
  } : command;
  const result = await attachmentRequest(home, project, ticket, request, offline);
  if (!('bytes' in result)) return result;
  if (command.type !== 'read') throw new Problem('usage');
  const { item, bytes, format } = result;
  try {
    const path = resolve(command.output);
    const parent = canonical(dirname(path));
    if (extension(extname(path).slice(1)) !== format || lstatSync(path, { throwIfNoEntry: false })
        || [project.repo, project.knowledge, home].some(root => contains(canonical(root), parent))
        || git(parent, ['rev-parse', '--git-dir'])) throw new Problem('artifactDestination');
    writeFileSync(path, bytes, { flag: 'wx', mode: 0o600, flush: true });
  } catch { throw new Problem('artifactDestination'); }
  return item;
}
