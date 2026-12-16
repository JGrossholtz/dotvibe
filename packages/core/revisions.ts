import { markerKey } from './markers.js';
import { tmpdir } from 'node:os';
import { git } from './git.js';
import { Problem } from './errors.js';
import { validId } from './tickets.js';

export const fullId = (oid: string) => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid);

export function trailers(message: string) {
  const values = { tickets: [] as string[], specs: [] as string[], requirements: [] as string[] };
  if (!/^(ticket|spec|requirement)\s*:/im.test(message)) return values;
  // The project commit guide puts one bracketed marker on each line before the ticket.
  message = message.replace(/((?:^\[(?:SPEC|REQ)-[^\]\n]+\]\r?\n)+)(?=^ticket: )/gim,
    block => block.replace(/^\[(SPEC|REQ)-([^\]\n]+)\]$/gm, (_: string, kind: string, name: string) =>
      (kind === 'SPEC' ? 'Spec: ' : 'Requirement: ') + kind + '-' + name));
  // Parse on stdin outside the source checkout. Never pass a message as a path or command.
  const parsed = git(tmpdir(), ['interpret-trailers', '--parse', '--no-divider'], { input: message });
  if (parsed === null) throw new Problem('traceUnavailable');
  for (const line of parsed.split('\n')) {
    const colon = line.indexOf(':');
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    const id = key === 'spec' || key === 'requirement' ? markerKey(value) : value;
    if (colon < 1 || !validId(id)) continue;
    const ids = key === 'ticket' ? values.tickets : key === 'spec' ? values.specs :
      key === 'requirement' ? values.requirements : null;
    if (ids && !ids.includes(id)) ids.push(id);
  }
  return values;
}

export type Revision = ReturnType<typeof trailers> & {
  oid: string; parents: string[]; author: string; date: string; summary: string;
};

function verify(repo: string, oid: string) {
  if (!fullId(oid) || git(repo, ['rev-parse', '--verify', oid + '^{commit}']) !== oid) throw new Problem('invalidRevision');
}

export function history(repo: string, head: string, previous?: string): Revision[] {
  verify(repo, head);
  const range = [head];
  if (previous && fullId(previous) && git(repo, ['merge-base', '--is-ancestor', previous, head]) !== null) {
    range.push('^' + previous);
  }
  const commits: Revision[] = [];
  const page = 256;
  for (;;) {
    const result = git(repo, ['log', '--no-show-signature', '--no-textconv', '--no-ext-diff', '--no-patch',
      '--no-notes', '--no-decorate', '--topo-order', '-z', '--format=%H%x00%P%x00%an%x00%aI%x00%s%x00%B',
      '--max-count=' + page, '--skip=' + commits.length, ...range, '--'], { maxBuffer: 32 * 1024 * 1024 });
    if (result === null) throw new Problem('traceUnavailable');
    const fields = result.split('\0');
    if (fields.pop() !== '' || fields.length % 6) throw new Problem('traceUnavailable');
    for (let i = 0; i < fields.length; i += 6) {
      const oid = fields[i]!, parents = fields[i + 1]!.split(' ').filter(Boolean);
      const time = Date.parse(fields[i + 3]!);
      if (!fullId(oid) || !parents.every(fullId) || !Number.isFinite(time)) throw new Problem('traceUnavailable');
      commits.push({ oid, parents, author: fields[i + 2]!, date: new Date(time).toISOString(),
        summary: fields[i + 4]!, ...trailers(fields[i + 5]!) });
    }
    if (fields.length < page * 6) return commits;
  }
}

export function revision(repo: string, record: Pick<Revision, 'oid' | 'parents'>) {
  verify(repo, record.oid);
  const first = record.parents[0];
  const range = first ? [first, record.oid] : [record.oid];
  if (first) verify(repo, first);
  const diff = (format: string[]) => git(repo, ['diff-tree', '--root', '-r', '--no-commit-id', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--no-color', ...format, ...range, '--'], { maxBuffer: 8 * 1024 * 1024 });
  const names = diff(['--name-only', '-z']);
  if (names === null) throw new Problem('traceUnavailable');
  return { files: names.split('\0').filter(Boolean), patch: diff(['-p']) };
}
