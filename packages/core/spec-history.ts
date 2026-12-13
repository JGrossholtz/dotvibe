import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Problem } from './errors.js';
import { git } from './git.js';
import { specSource } from './requirements.js';
import { fullId } from './revisions.js';
import { currentSpecs, specTree } from './spec-tree.js';
import { type Project, repository, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

type Tree = ReturnType<typeof specTree>;
type Origin = { oid: string | null; author: string | null; date: string | null };
type Snapshot = Origin & { tree: Tree };
type Document = ReturnType<Tree['show']> & Origin & {
  links: { file: string; id: string; requirements: string[] }[];
};
const invalid = () => new Problem('invalidRevision');
const maxBuffer = 32 * 1024 * 1024;
const prefix = '.vibe/docs/specs';

// Read only regular Markdown blobs under the knowledge repository's specs tree.
// Batch by object ID so a renamed file never has to be opened by its old path.
function committed(repo: string, oid: string, cache: Map<string, string>) {
  const listing = git(repo, ['ls-tree', '-r', '-z', '--full-tree', oid, '--', prefix], { maxBuffer });
  if (listing === null || listing.includes('\ufffd')) throw invalid();
  const files = listing.split('\0').flatMap(row => {
    const match = /^100(?:644|755) blob ([a-f0-9]+)\t\.vibe\/(docs\/specs\/[^\x00-\x1f]+\.md)$/.exec(row);
    return match && fullId(match[1]!) ? [{ blob: match[1]!, file: match[2]! }] : [];
  });
  const missing = [...new Set(files.map(f => f.blob).filter(blob => !cache.has(blob)))];
  if (missing.length) {
    const output = git(repo, ['cat-file', '--batch'], { input: missing.join('\n') + '\n', maxBuffer });
    if (output === null || output.includes('\ufffd')) throw invalid();
    const bytes = Buffer.from(output);
    let offset = 0;
    for (const blob of missing) {
      const end = bytes.indexOf(10, offset);
      const [id, kind, size] = bytes.toString('utf8', offset, end).split(' ');
      if (end < 0 || id !== blob || kind !== 'blob' || !size || !/^\d+$/.test(size)) throw invalid();
      offset = end + 1 + Number(size);
      if (bytes[offset] !== 10) throw invalid();
      cache.set(blob, bytes.toString('utf8', end + 1, offset).replaceAll('\r\n', '\n'));
      offset++;
    }
    if (offset !== bytes.length) throw invalid();
  }
  return specTree(files.flatMap(({ file, blob }) => specSource(file, cache.get(blob)!) ?? []));
}

function origin(oid: string, author: string, date: string) {
  if (!fullId(oid) || !Number.isFinite(Date.parse(date))) throw invalid();
  return { oid, author, date: new Date(date).toISOString() };
}

function read(snapshot: Snapshot, id: string, withLinks = true): Document {
  const { tree, ...source } = snapshot;
  const links = withLinks ? [...tree.docs.values()].map(({ file, id, requirements }) =>
    ({ file, id, requirements: requirements.map(rule => rule.id) })) : [];
  return { ...tree.show(id), ...source, links };
}

function summary({ body, raw, children, requirements, links, ...row }: Document) {
  return row;
}

export function specHistory(project: Project) {
  const storage = project.storage ?? (project.knowledge === join(project.repo, '.vibe') ? 'embedded' : 'external-local');
  const repo = storage === 'external-local' ? null : dirname(project.knowledge);
  const head = repo && git(repo, ['rev-parse', '--verify', 'HEAD^{commit}']);
  const cache = new Map<string, string>();
  const working = (): Snapshot => ({ tree: currentSpecs(project), oid: null, author: null, date: null });

  function at(oid: string): Snapshot {
    if (!repo || !head || !fullId(oid) || git(repo, ['merge-base', '--is-ancestor', oid, head]) !== '') throw invalid();
    const meta = git(repo, ['log', '-1', '--no-show-signature', '--no-notes', '--format=%an%x00%aI', oid, '--']);
    if (!meta) throw invalid();
    const [author, date] = meta.split('\0');
    return { tree: committed(repo, oid, cache), ...origin(oid, author!, date!) };
  }

  function history(id: string) {
    const entries: ReturnType<typeof summary>[] = [];
    function add(snapshot: Snapshot) {
      if (!snapshot.tree.docs.has(id) && !snapshot.tree.owners.has(id)) return;
      const row = summary(read(snapshot, id, false));
      const prev = entries.at(-1);
      if (prev?.sha256 === row.sha256 && prev.file === row.file
          && prev.breadcrumb.map(d => d.id).join('/') === row.breadcrumb.map(d => d.id).join('/')) entries.pop();
      entries.push(row);
    }
    add(working());
    if (repo && head) {
      const log = git(repo, ['log', '--topo-order', '--no-notes', '--no-show-signature', '-z',
        '--format=%H%x00%an%x00%aI', head, '--', prefix], { maxBuffer });
      if (log === null) throw invalid();
      const fields = log.split('\0');
      if (fields.pop() !== '' || fields.length % 3) throw invalid();
      for (let i = 0; i < fields.length; i += 3) {
        const meta = origin(fields[i]!, fields[i + 1]!, fields[i + 2]!);
        add({ tree: committed(repo, meta.oid, cache), ...meta });
      }
    }
    if (!entries.length) throw new Problem('missingSpec');
    return { storage, head, entries, shallow: !!repo && git(repo, ['rev-parse', '--is-shallow-repository']) === 'true' };
  }

  function published(id: string, release: string) {
    if (!validId(release)) throw new Problem('invalidVersion');
    try {
      const data = decode(readKnowledge(project.knowledge, 'releases/' + release + '/manifest.yaml'));
      const knowledge = (data.revisions as { knowledge: { oid: string; repository: string } }).knowledge;
      const source = repository(project);
      const settings = decode(readKnowledge(project.knowledge, 'project.yaml')).knowledge as { id?: string };
      const expected = storage === 'external-git' ? settings.id ?? source + '-knowledge' : source;
      if (data.id !== release || data.state !== 'published' || knowledge.repository !== expected
          || typeof knowledge.oid !== 'string' || !Array.isArray(data.specs)) throw invalid();
      const document = read(at(knowledge.oid), id);
      const pins = data.specs.filter(s => s?.id === document.id);
      if (pins.length !== 1 || pins[0].revision !== document.revision) throw invalid();
      return document;
    } catch { throw new Problem('missingManifest'); }
  }

  function show(id: string, revision = 'working', version?: string) {
    if (version !== undefined) return published(id, version);
    if (revision === 'working') return read(working(), id);
    if (fullId(revision)) return read(at(revision), id);
    if (!/^[1-9]\d*$/.test(revision)) throw invalid();
    const matching = history(id).entries.filter(e => e.revision === Number(revision));
    if (!matching.length) throw invalid();
    if (new Set(matching.map(e => e.sha256)).size > 1) throw new Problem('ambiguousSpec');
    const entry = matching[0]!;
    return read(entry.oid ? at(entry.oid) : working(), id);
  }

  function compare(id: string, from: string, to: string) {
    const a = show(id, from), b = show(id, to);
    const requirements = requirementChanges(a, b);
    return { from: summary(a), to: summary(b), requirements, patch: markdownDiff(a.raw, b.raw) };
  }
  return { history, show, compare };
}

type IdentifiedText = Pick<Document, 'requirements'>;

export function requirementChanges(a: IdentifiedText, b: IdentifiedText) {
  const before = new Map(a.requirements.map(r => [r.id, r.text]));
  const after = new Map(b.requirements.map(r => [r.id, r.text]));
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter(id => before.get(id) !== after.get(id))
    .map(id => ({ id, change: before.has(id) ? after.has(id) ? 'changed' : 'removed' : 'added' }));
}

export function markdownDiff(from: string, to: string) {
  const dir = mkdtempSync(join(tmpdir(), 'dotvibe-diff-'));
  try {
    writeFileSync(join(dir, 'before.md'), from, { mode: 0o600, flag: 'wx' });
    writeFileSync(join(dir, 'after.md'), to, { mode: 0o600, flag: 'wx' });
    const diff = git(dir, ['diff', '--no-index', '--no-ext-diff', '--no-textconv', '--no-color', '--text',
      '--', 'before.md', 'after.md'], { maxBuffer });
    if (diff === null) throw invalid();
    return diff;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
