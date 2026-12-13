import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { cli, command, fixture } from './helpers.mjs';
import { base, content, leaf, nested, rule, specLab, specsIn, target } from './specs.mjs';

test('AG-233 · compare two revisions across a rename, new parent and unchanged descendants', t => {
  const lab = specLab(t);
  const a = lab.commit();
  const raw = lab.move();
  const b = lab.commit('Move the paper settings');
  lab.put('independent.md', 'SPEC-THIRD-001', null, 'A separate root');
  lab.commit('An unrelated spec');
  const status = () => [lab.git('rev-parse', 'HEAD'), lab.git('status', '--porcelain'), lab.git('show-ref')];
  const before = status();
  const entries = lab.spec(['history', leaf]).entries;
  assert.deepEqual(entries.map(row => [row.oid, row.revision, row.file]), [
    [b, 2, 'docs/specs/print/setup.md'], [a, 1, 'docs/specs/paper.md']
  ]);
  assert.ok(entries.every(e => e.author && Number.isFinite(Date.parse(e.date)) && e.approval === null));
  assert.deepEqual(lab.spec(['history', nested]).entries.map(e => e.oid), [b, a]);
  const old = lab.spec(['show', rule, '--revision', '1']);
  assert.deepEqual(old.breadcrumb.map(x => x.id), [base, leaf]);
  assert.equal(old.raw, lab.original);
  assert.equal(old.oid, a);
  const diff = lab.spec(['compare', leaf, a, b]);
  assert.deepEqual(diff.requirements, [{ id: rule, change: 'changed' }]);
  assert.deepEqual([diff.from.parent, diff.to.parent], [base, target]);
  assert.equal(diff.to.file, 'docs/specs/print/setup.md');
  assert.match(diff.patch, /^-Keep \*\*13 mm/m);
  assert.match(diff.patch, /^\+Keep \*\*18 mm/m);
  assert.equal(lab.spec(['show', leaf, '--revision', b]).raw, raw);
  assert.deepEqual(status(), before);
  lab.put(lab.second, leaf, target, 'Paper setup', content(20), 2);
  const working = lab.spec(['compare', leaf, b, 'working']);
  assert.match(working.patch, /^\+Keep \*\*20 mm/m);
  assert.equal(working.to.oid, null);
  assert.equal(lab.spec(['show', leaf, '--revision', '2'], 1).code, 'ambiguousSpec');
  assert.equal(lab.spec(['show', leaf, '--revision', 'HEAD'], 1).code, 'invalidRevision');
});

test('reject unrelated commits, retain a removed revision and follow a requirement to its next owner', t => {
  const lab = specLab(t);
  const initial = lab.commit();
  const original = lab.git('branch', '--show-current');
  lab.git('switch', '-qc', 'unrelated');
  lab.move();
  const other = lab.commit('Unmerged');
  lab.git('switch', '-q', original);
  assert.equal(lab.spec(['show', leaf, '--revision', other], 1).code, 'invalidRevision');
  lab.put(lab.first, leaf, base, 'Paper setup', '# No longer here\n', 2);
  lab.put('zoom.md', target, null, 'Preview', content(), 2, { approval: 'REVIEW-02' });
  const sha = lab.commit();
  assert.equal(lab.spec(['show', rule]).id, target);
  assert.deepEqual(lab.spec(['history', rule]).entries.map(e => e.id), [target, leaf]);
  assert.equal(lab.spec(['show', rule, '--revision', sha]).approval, 'REVIEW-02');
  assert.deepEqual(lab.spec(['compare', leaf, initial, sha]).requirements.map(e => e.change), ['removed', 'removed']);
  rmSync(join(lab.root, 'zoom.md'));
  lab.commit();
  assert.equal(lab.spec(['show', rule], 1).code, 'missingSpec');
  assert.equal(lab.spec(['show', rule, '--revision', initial]).id, leaf);
  assert.equal(lab.spec(['history', rule]).entries[0].oid, sha);
});

test('use the knowledge revision in a published manifest and refuse incomplete or mismatched pins', t => {
  const lab = specLab(t);
  const oid = lab.commit();
  lab.move();
  lab.commit();
  const folder = join(lab.knowledge, 'releases/VER-001');
  mkdirSync(folder, { recursive: true });
  const show = ['show', leaf, '--target-version', 'VER-001'];
  assert.equal(lab.spec(show, 1).code, 'missingManifest');
  const manifest = { id: 'VER-001', state: 'published', specs: [{ id: leaf, revision: 1 }],
    revisions: { knowledge: { repository: 'button-lab', oid } } };
  const save = () => writeFileSync(join(folder, 'manifest.yaml'), stringify(manifest));
  save();
  assert.equal(lab.spec(show).raw, lab.original);
  manifest.specs[0].revision = 2;
  save();
  assert.equal(lab.spec(show, 1).code, 'missingManifest');
  manifest.specs[0].revision = 1;
  manifest.revisions.knowledge.repository = 'other';
  save();
  assert.equal(lab.spec(show, 1).code, 'missingManifest');
});

for (const storage of ['external-git', 'external-local']) {
  test('DV-233 · read ' + storage + ' without reading history from the source repository', t => {
    const { git, repo, root, knowledge } = fixture(t);
    const docs = join(root, 'knowledge');
    const before = [git('show-ref'), git('status', '--porcelain')];
    const local = storage === 'external-local';
    if (!local) {
      mkdirSync(docs);
      git('-C', docs, 'init', '-q', '-b', 'manuals');
    }
    const invoke = (args, code = 0) => {
      const result = command(repo, process.execPath, [cli, ...args, '--json', '--home', join(root, 'worker')], code);
      return JSON.parse(result.stdout || result.stderr);
    };
    invoke(['init', '--storage', storage, '--knowledge', knowledge, '--apply']);
    const lab = specsIn(knowledge);
    if (!local) {
      git('-C', docs, 'add', '.vibe/docs/specs');
      git('-C', docs, '-c', 'user.name=Proof', '-c', 'user.email=proof@local.invalid', 'commit', '-qm', 'Write manuals');
    }
    lab.move();
    const history = invoke(['spec', 'history', leaf]);
    assert.equal(history.storage, storage);
    assert.equal(history.entries[0].oid, null);
    assert.equal(history.entries.length, local ? 1 : 2);
    if (local) assert.equal(invoke(['spec', 'show', leaf, '--revision', git('rev-parse', 'HEAD')], 1).code, 'invalidRevision');
    else assert.equal(invoke(['spec', 'show', leaf, '--revision', '1']).oid, git('-C', docs, 'rev-parse', 'HEAD'));
    assert.deepEqual([git('show-ref'), git('status', '--porcelain')], before);
  });
}
