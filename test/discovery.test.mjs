import test from 'node:test';
import { currentSpecs } from '../dist/packages/core/spec-tree.js';
import { readTicket } from '../dist/packages/core/tickets.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, symlinkSync, existsSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { command, fixture } from './helpers.mjs';
import { clientForProject } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';
import { waiting, linux } from './discussion.mjs';
import { sampleRunner } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

function project(t) {
  const { root, repo, git } = fixture(t);
  const home = join(root, 'worker');
  const put = (path, data) => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), data);
  };
  put('docs/specs/tax.md', 'Tax is rounded up. REQ-TAX-001');
  put('docs/architecture/api.md', 'REST tax API');
  put('test/tax.test.js', '// REQ-TAX-001\nthrow Error("never run")');
  put('tax.js', 'export const tax = price => Math.round(price / 5)');
  put('notes.md', 'Check tax.');
  put('.env', 'DO_NOT_TRANSMIT=never');
  const save = () => {
    git('add', '-f', 'docs', 'test', 'tax.js', 'notes.md', '.env');
    git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
  };
  save();
  return { repo, root, home, git, put, save, ...clientForProject(t, repo, home) };
}

test('DV-318 · setup reports categories and Git modules without reading outside links or initializing a checkout', t => {
  const lab = project(t);
  const { git, repo, root, invoke } = lab;
  const lib = join(root, 'lib');
  command(root, 'git', ['clone', '-q', repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'vendor/api');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Module');
  if (process.platform !== 'win32') symlinkSync(join(root, 'lib', 'tax.js'), join(repo, 'test', 'outside.test.js'));
  const check = () => invoke(['init']).inventory;
  const first = check();
  assert.ok(first);
  assert.equal(first.modules[0].state, 'available');
  assert.equal(first.files.find(f => f.path === 'docs/specs/tax.md').kind, 'specs');
  assert.equal(first.files.find(f => f.path === 'docs/architecture/api.md').kind, 'architecture');
  assert.equal(first.files.find(f => f.path === 'test/tax.test.js').kind, 'tests');
  assert.ok(!first.files.some(f => f.path.startsWith('vendor/') || f.path.includes('outside')));
  lab.put('vendor/api/tax.js', 'modified');
  assert.equal(check().modules[0].state, 'modified');
  git('submodule', 'deinit', '-f', '--', 'vendor/api');
  const status = git('status', '--porcelain');
  assert.equal(check().modules[0].state, 'missing');
  assert.equal(git('status', '--porcelain'), status);
  assert.equal(existsSync(join(repo, '.vibe')), false);
});

const model = 'gpt-6.3-astra';
async function configured(t, mode = 'discovery') {
  const lab = project(t);
  lab.invoke(['init', '--apply']);
  const initial = await lab.start(['--offline']);
  initial.child.kill();
  await initial.closed;
  const f = join(lab.home, 'worker.yaml');
  writeFileSync(f, stringify({ ...parse(readFileSync(f, 'utf8')), runners: { codex: {
    executable: sampleRunner(lab.home, mode), enabled: true, models: [model, 'gpt-6.2-sol'], allow_network: false, use_cli_login: false
  } } }));
  const daemon = await lab.start(['--offline']);
  const owner = await connectViewer(lab, daemon, ['--allow-spec']);
  const read = async () => (await owner('/v1/discovery')).json();
  const post = async (action, state, fields = {}) => {
    const response = await owner('/v1/discovery', message({ action, ...fields }, state.revision));
    const data = await response.json();
    assert.equal(response.status, 200, JSON.stringify(data).slice(0, 250));
    return data;
  };
  return { ...lab, owner, daemon, read, post, seen: join(lab.home, 'providers/codex/seen') };
}

test('DV-318 · authorized analysis isolates drafts and gaps, preserves native tests and reviews every eligible source span', linux, async t => {
  const lab = await configured(t);
  const { read, post, git, repo } = lab;
  lab.put('tax.js', '//'.padEnd(65000, 'a') + '\nexport function lastSpan() {}');
  lab.save();
  const head = git('rev-parse', 'HEAD');
  const first = await read();
  assert.ok(first.revision);
  const links = [{ path: 'notes.md', kind: 'specs' }, { path: 'test/tax.test.js', kind: 'tests' }];
  const saved = await post('save', first, { links, chat: 'fr', code: 'en' });
  assert.deepEqual((await read()).links, links);
  assert.equal(existsSync(lab.seen), false);
  assert.equal((await lab.owner('/v1/discovery', message({ action: 'run', model }, first.revision))).status, 409);
  const guest = await connectViewer(lab, lab.daemon);
  assert.equal((await guest('/v1/discovery', message({ action: 'run', model }, saved.revision))).status, 403);
  const status = git('status', '--porcelain');
  const started = await post('run', saved, { model });
  const { job } = await waiting(read, s => s.job?.state !== 'running', 30000);
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(started.plan.branch, job.branch);
  assert.equal(command(job.path, 'git', ['branch', '--show-current']).stdout.trim(), job.branch);
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('status', '--porcelain'), status);
  const reports = job.outputs.map(file => readFileSync(join(job.path, file), 'utf8')).join('\n');
  for (const phrase of ['rounds to nearest', 'exports tax', 'says up', 'REQ-TAX-001', 'stage: backlog', 'rounding boundary']) assert.ok(reports.includes(phrase), phrase);
  const draft = { repo, knowledge: join(job.path, '.vibe') };
  const ticket = readTicket(draft, job.ticket);
  assert.equal(ticket.stage, 'backlog');
  const spec = currentSpecs(draft).docs.get(ticket.specs[0]);
  assert.match(spec.requirements[0].id, /^REQ-AUDIT[A-Z0-9]+-1$/);
  const trace = parse(readFileSync(join(job.path, job.outputs.find(p => p.endsWith('.yaml'))), 'utf8'));
  assert.equal(trace.history, undefined);
  const entry = trace.files.find(f => f.path === 'test/tax.test.js');
  assert.deepEqual(entry.markers, ['REQ-TAX-001']);
  assert.deepEqual(entry.proposed_specs, ticket.specs);
  const marker = '[' + spec.requirements[0].id + ']';
  const architecture = readFileSync(join(job.path, job.outputs.find(p => p.includes('/arch/'))), 'utf8');
  assert.ok(spec.raw.includes('[' + spec.id + ']'));
  assert.ok(spec.raw.includes('## ' + marker + ' — '));
  assert.ok(architecture.includes('[' + spec.id + ']'));
  assert.ok(architecture.split(marker).length > 2, 'repeat the marker in each related section');
  assert.equal(readFileSync(join(repo, 'test/tax.test.js'), 'utf8'), readFileSync(join(job.path, 'test/tax.test.js'), 'utf8'));
  const seen = readFileSync(lab.seen, 'utf8');
  assert.match(seen, /lastSpan/);
  assert.match(seen, /French/);
  assert.doesNotMatch(seen, /DO_NOT_TRANSMIT/);
  assert.notEqual((await read()).plan.branch, job.branch);
});

test('DV-318 · stop and resume the same analysis in the same checkout', linux, async t => {
  const lab = await configured(t, 'wait');
  const start = await lab.post('run', await lab.read(), { model, history: true, effort: 'high' });
  await waiting(async () => existsSync(lab.seen), Boolean);
  await lab.post('stop', start);
  const paused = await waiting(lab.read, s => s.job.state === 'paused');
  lab.put('tax.js', '// New checkout content must stay out of the resumed run');
  lab.save();
  await lab.post('resume', await lab.read(), { model: 'gpt-6.2-sol', effort: 'medium' });
  const done = await waiting(lab.read, s => s.job.state === 'completed');
  assert.equal(done.job.path, start.plan.path);
  assert.equal(done.job.history, true);
  assert.equal(done.job.effort, 'medium');
  assert.equal(done.job.model, 'gpt-6.2-sol');
  assert.deepEqual(done.job.previousAnalysts, [{ model, effort: 'high', throughReport: 0 }]);
  assert.equal(done.job.head, paused.job.head);
  const seen = readFileSync(lab.seen, 'utf8');
  assert.doesNotMatch(seen, /New checkout content/);
  const efforts = seen.trim().split('\n').map(s => JSON.parse(s).effort);
  assert.equal(efforts[0], 'high');
  assert.ok(efforts.slice(1).length && efforts.slice(1).every(level => level === 'medium'));
});

test('DV-318 · first open reviews links, languages, access and generated evidence in Configuration', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const lab = await configured(t);
  const { browser, snapshot } = await browserLab(t, 'AG-318');
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.invoke(['view', '--allow-spec']).url);
  await button('Review existing project').click();
  await page.getByLabel('Agent conversations').selectOption('fr');
  await page.getByLabel('Classify notes.md', { exact: true }).selectOption('specs');
  await button('Save configuration').click();
  await page.getByText('Configuration saved', { exact: true }).waitFor();
  await page.reload();
  await button('Configuration').click();
  assert.equal(await page.getByLabel('Agent conversations').inputValue(), 'fr');
  assert.equal(await page.getByLabel('Classify notes.md', { exact: true }).inputValue(), 'specs');
  await page.getByLabel('Analysis reasoning effort', { exact: true }).selectOption('high');
  await button('Save analyst settings').click();
  await page.getByText('Analyst settings saved', { exact: true }).waitFor();
  await page.reload();
  await button('Configuration').click();
  assert.equal(await page.getByLabel('Analysis reasoning effort', { exact: true }).inputValue(), 'high');
  await button('Review analysis').click();
  const history = page.getByRole('checkbox', { name: 'Include Git history' });
  assert.equal(await history.isChecked(), true);
  await history.uncheck();
  assert.equal(await page.getByLabel('Reasoning effort', { exact: true }).inputValue(), 'high');
  assert.equal(existsSync(lab.seen), false);
  await button('Start analysis').click();
  await page.getByText('Analysis complete', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByText('tax.js rounds to nearest.', { exact: true }).waitFor();
  assert.ok(!(await lab.read()).job.history);
  assert.equal((await lab.read()).job.effort, 'high');
  await snapshot(page, 'completed');
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test('DV-318 · selected submodule pins and exclusions survive restart with external links', async t => {
  const lab = project(t);
  const { root, repo, git, invoke } = lab;
  const dir = join(root, 'documentation');
  const lib = join(root, 'engine');
  command(root, 'git', ['clone', '-q', repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'engine');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Module');
  const before = git('status', '--porcelain');
  invoke(['init', '--apply', '--storage', 'external-local', '--knowledge', dir]);
  const first = await lab.start(['--offline']);
  const request = await connectViewer(lab, first);
  const get = async client => (await client('/v1/discovery')).json();
  const post = async (state, data) => (await request('/v1/discovery', message(data, state.revision))).json();
  const start = await get(request);
  assert.ok(!start.inventory.files.some(f => f.module));
  const select = await post(start, { action: 'select', modules: ['engine'] });
  const links = [{ path: 'engine/test/tax.test.js', kind: 'tests' }];
  const saved = await post(select, { action: 'save', links, omit: ['notes.md'], chat: 'en', code: 'fr' });
  assert.deepEqual(saved.links, links);
  first.child.kill();
  await first.closed;
  const again = await get(await connectViewer(lab, await lab.start(['--offline'])));
  assert.equal(again.code, 'fr');
  assert.deepEqual(again.links, links);
  assert.deepEqual(again.omit, ['notes.md']);
  assert.deepEqual(again.modules, ['engine']);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(existsSync(join(repo, '.vibe')), false);
});

test('DV-318 · setup and analysis never run a local Git content filter', linux, async t => {
  const lab = await configured(t);
  const { git, put } = lab;
  put('.gitattributes', 'tax.js filter=probe\n');
  git('add', '.gitattributes');
  lab.save();
  git('config', 'filter.probe.clean', 'touch ran-filter && cat');
  git('config', 'filter.probe.smudge', 'touch ran-filter && cat');
  put('tax.js', 'dirty');
  lab.invoke(['init']);
  assert.equal(existsSync(join(lab.repo, 'ran-filter')), false);
  const state = await lab.read();
  const response = await lab.owner('/v1/discovery', message({ action: 'run', model }, state.revision));
  assert.equal(response.status, 409);
  assert.equal(existsSync(lab.seen), false);
});

test('DV-318 · the regular Spec agent receives separate conversation and code preferences', linux, async t => {
  const { agentProject } = await import('./workflow-runner.mjs');
  const { post } = await import('./print-lab.mjs');
  const lab = await agentProject(t);
  const review = await lab.get('discovery');
  const response = await lab.request('discovery', post({ action: 'save', code: 'en', chat: 'fr', links: [] }, review.revision));
  assert.equal(response.status, 200);
  await lab.send('start');
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  assert.match(lab.calls()[0].input.language_policy, /French for user-facing.*US English for new code/);
});

test('DV-319 · a large repository uses its recorded dependency and excludes operational data', linux, async t => {
  const lab = await configured(t);
  const { root, repo, git, put } = lab;
  const lib = join(root, 'engine');
  command(root, 'git', ['clone', '-q', repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'engine');
  put('exports/accounts.md', 'DO_NOT_TRANSMIT');
  put('service.log', 'DO_NOT_TRANSMIT');
  put('src/config.ts', 'const apiKey = "AIza' + 'x'.repeat(35) + '"; // DO_NOT_TRANSMIT');
  for (let n = 0; n < 128; n++) put('src/item' + n + '.ts', '// fixture ' + 'x'.repeat(1800));
  git('add', 'exports', 'service.log', 'src');
  lab.save();
  put('engine/tax.js', 'DO_NOT_TRANSMIT');
  git('-C','engine','add','tax.js');
  git('-C','engine','-c','user.name=Tester','-c','user.email=test@example.invalid','commit','-qm','Different HEAD');
  const before = git('-C','engine','rev-parse','HEAD');
  const state = await lab.post('select', await lab.read(), { modules: ['engine'] });
  const selected = state.inventory.modules[0];
  assert.equal(selected.state, 'different');
  assert.equal(selected.inspected, selected.pin);
  await lab.post('run', state, { model });
  const end = await waiting(lab.read, s => s.job.state !== 'running', 30000);
  assert.equal(end.job.state, 'completed', end.job.reason);
  const seen = readFileSync(lab.seen, 'utf8');
  assert.doesNotMatch(seen, /DO_NOT_TRANSMIT/);
  assert.match(seen, /engine\/tax.js/);
  assert.match(seen, /item127.ts/);
  assert.ok(end.job.batches <= 3);
  assert.equal(git('-C','engine','rev-parse','HEAD'), before);
});

test('DV-321 · relate current lines to Git changes, never send deleted text or commit messages', linux, async t => {
  const lab = await configured(t);
  const { git, put, save, post, read } = lab;
  const commit = ['-c', 'user.name=Hidden Author', '-c', 'user.email=author@example.invalid', 'commit', '-qm'];
  put('tax.js', 'export const vat = 20;\n// DO_NOT_TRANSMIT retired behavior\n');
  git('add', 'tax.js');
  git(...commit, 'DO_NOT_TRANSMIT private subject');
  const first = git('rev-parse', 'HEAD');
  put('tax.js', 'export const vat = 20;\nexport const tax = price => price * vat / 100;\n');
  save();
  const second = git('rev-parse', 'HEAD');
  const lib = join(lab.root, 'engine');
  command(lab.root, 'git', ['clone', '-q', lab.repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'engine');
  git(...commit, 'Add engine');
  put('engine/tax.js', 'DO_NOT_TRANSMIT unpinned change');
  git('-C', 'engine', 'add', 'tax.js');
  git('-C', 'engine', ...commit, 'Local only');
  const tip = git('-C', 'engine', 'rev-parse', 'HEAD');
  const before = git('status', '--porcelain');
  const selected = await post('select', await read(), { modules: ['engine'] });
  const state = await post('save', selected, { omit: ['notes.md', 'engine/notes.md'], links: [], chat: 'fr', code: 'en' });
  await post('run', state, { model, history: true });
  const { job } = await waiting(read, s => s.job?.state !== 'running', 30000);
  assert.equal(job.state, 'completed', job.reason);
  const seen = readFileSync(lab.seen, 'utf8');
  assert.doesNotMatch(seen, /DO_NOT_TRANSMIT|Hidden Author|author@example|notes\.md|\.env/);
  const calls = seen.trim().split('\n').map(line => JSON.parse(line));
  const trace = parse(readFileSync(join(job.path, job.outputs.find(p => p.endsWith('.yaml'))), 'utf8'));
  assert.ok(trace.history, 'retain local commit map');
  for (const call of calls.filter(c => c.input.phase === 'reading')) {
    assert.equal(new Set(call.input.evidence.map(e => e.history.repository)).size, 1, 'keep repositories separate during reading');
  }
  for (const repository of ['.', 'engine']) {
    const record = trace.history.find(h => h.repository === repository);
    assert.equal(record.revision, repository === '.' ? git('rev-parse', 'HEAD') : second);
    assert.equal(record.shallow, false);
    assert.equal(record.commits.length, Number(git('rev-list', '--count', record.revision)));
    assert.ok(!record.commits.includes(tip));
    const path = repository === '.' ? 'tax.js' : 'engine/tax.js';
    const file = calls.flatMap(c => c.input.evidence).find(f => f.path === path);
    assert.equal(file.history.repository, repository);
    assert.equal(file.history.firstLine, 1);
    const change = oid => file.history.changes.find(c => record.commits[c.commit - 1] === oid);
    assert.deepEqual(change(first).lines, [[1, 1]]);
    assert.deepEqual(change(second).lines, [[2, 2]]);
    assert.equal(change(second).added, 1);
    assert.equal(change(second).deleted, 1);
    assert.deepEqual(trace.files.find(f => f.path === path).changes, file.history.changes);
  }
  assert.match(calls[0].instructions, /two or three related commits/);
  assert.match(calls[0].instructions, /no marker quota/i);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(git('-C', 'engine', 'rev-parse', 'HEAD'), tip);
});

test('DV-322 · fresh analysis separates evidence, synthesis and source checks across runs', linux, async t => {
  const lab = await configured(t, 'audit-locations');
  lab.put('notes.md', 'a'.repeat(52000));
  lab.save();
  const state = await lab.read();
  const request = effort => message({ action: 'run', model, effort }, state.revision);
  assert.equal((await lab.owner('/v1/discovery', request('unknown'))).status, 400);
  const run = async () => {
    await lab.post('run', await lab.read(), { model, effort: 'high', history: true });
    const { job } = await waiting(lab.read, s => s.job?.state !== 'running', 30000);
    assert.equal(job.state, 'completed', job.reason);
    return job;
  };
  const first = await run();
  const calls = () => readFileSync(lab.seen, 'utf8').trim().split('\n').map(s => JSON.parse(s));
  const before = calls();
  assert.ok(before.every(c => c.effort === 'high' && c.ephemeral && !c.resume));
  const order = before.filter(c => c.input.phase === 'reading').flatMap(c => c.input.evidence.map(s => s.path));
  assert.ok(order.indexOf('tax.js') >= 0 && order.indexOf('tax.js') < order.indexOf('notes.md'),
    'read implementation before docs and tests');
  assert.match(before[0].instructions, /one independently testable behavior/i);
  assert.match(before[0].instructions, /path:line/);
  assert.match(before[0].instructions, /assertion/i);
  assert.equal(before.at(-1).input.phase, 'synthesis');
  assert.match(before.at(-1).instructions, /reconcile/i);
  assert.notEqual(before[0].instructions, before.at(-1).instructions);
  assert.equal(first.measurements.candidates, 4);
  assert.equal(first.measurements.located, 1);
  assert.equal(first.measurements.calls, before.length);
  assert.ok(first.measurements.providerMs > 0);
  const output = (job, part) => readFileSync(join(job.path, job.outputs.find(p => p.includes(part))), 'utf8');
  const spec = output(first, '/specs/');
  assert.equal(spec.match(/^## \[REQ-/gm).length, 4);
  assert.doesNotMatch(spec, /Overview only/);
  const trace = parse(output(first, '/trace/'));
  assert.equal(trace.effort, 'high');
  assert.match(trace.prompt_sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(trace.measurements, first.measurements);
  assert.equal(trace.unlocated.length, 3);
  const second = await run();
  assert.notEqual(second.path, first.path);
  assert.notEqual(second.branch, first.branch);
  assert.equal(output(first, '/specs/'), spec);
  assert.equal(calls().length, before.length * 2);
  assert.equal(second.measurements.calls, before.length);
});

test('DV-322 · an effort absent from the model catalog stops before the first turn', linux, async t => {
  const lab = await configured(t);
  await lab.post('run', await lab.read(), { model, effort: 'xhigh' });
  const { job } = await waiting(lab.read, s => s.job?.state !== 'running');
  assert.equal(job.state, 'paused');
  assert.equal(job.effort, 'xhigh');
  assert.equal(existsSync(lab.seen), false);
});

test('DV-325 · only the owner can save a supported analyst default', linux, async t => {
  const lab = await configured(t);
  const guest = await connectViewer(lab, lab.daemon);
  const state = await lab.read();
  const body = (effort, chosen = model) => message({ action: 'save_analyst', model: chosen, effort }, state.revision);
  assert.equal((await guest('/v1/discovery', body('high'))).status, 403);
  const unsupported = await lab.owner('/v1/discovery', body('xhigh'));
  assert.equal((await unsupported.json()).code, 'invalidEffort');
  const unknown = await lab.owner('/v1/discovery', body('high', 'unavailable-fixture'));
  assert.equal((await unknown.json()).code, 'modelUnavailable');
  assert.equal((await lab.read()).analyst, undefined);
  const saved = await lab.post('save_analyst', state, { model, effort: 'medium' });
  assert.deepEqual(saved.analyst, { model, effort: 'medium' });
  assert.equal(saved.fingerprint, state.fingerprint);
  assert.equal(saved.job, undefined);
  assert.equal(existsSync(lab.seen), false);
});
