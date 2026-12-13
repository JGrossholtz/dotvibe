import { randomUUID } from 'node:crypto';
import { lstatSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { extension, inspected, readBounded } from '../../packages/core/attachment-format.js';
import { offlineAttachments } from '../../packages/core/daemon.js';
import { Problem } from '../../packages/core/errors.js';
import { git } from '../../packages/core/git.js';
import { cliAuthor } from '../../packages/core/thread.js';
import type { Project } from '../../packages/core/tickets.js';
import { canonical, contains } from '../../packages/core/worker.js';

type Command = { type: 'add'; file: string; message?: string; sha256?: string; key?: string }
  | { type: 'list' } | { type: 'read'; id: string; output: string };

export async function attachmentCommand(home: string, project: Project, ticket: string, command: Command) {
  return offlineAttachments(home, project, ticket, store => {
    if (command.type === 'list') return store.list();
    if (command.type === 'add') {
      const format = extension(extname(command.file).slice(1));
      const input = inspected(readBounded(command.file), format, command.sha256);
      return store.put(cliAuthor, command.key ?? randomUUID(), store.revision, input, command.message).item;
    }
    const { item, bytes, format } = store.content(command.id);
    try {
      const path = resolve(command.output);
      const parent = canonical(dirname(path));
      if (extension(extname(path).slice(1)) !== format || lstatSync(path, { throwIfNoEntry: false })
          || [project.repo, project.knowledge, home].some(root => contains(canonical(root), parent))
          || git(parent, ['rev-parse', '--git-dir'])) throw new Problem('artifactDestination');
      writeFileSync(path, bytes, { flag: 'wx', mode: 0o600, flush: true });
    } catch { throw new Problem('artifactDestination'); }
    return item;
  });
}
