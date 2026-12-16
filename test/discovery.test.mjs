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
  assert.equal(spec.requirements[0].id, 'REQ-0001');
  const trace = parse(readFileSync(join(job.path, job.outputs.find(p => p.endsWith('.yaml'))), 'utf8'));
  assert.equal(trace.history, undefined);
  const entry = trace.files.find(f => f.path === 'test/tax.test.js');
  assert.deepEqual(entry.markers, ['REQ-TAX-001']);
  assert.deepEqual(entry.proposed_specs, ticket.specs);
  const marker = '[REQ-0001-BILLING:NEAREST-TAX-AMOUNT]';
  const architecture = readFileSync(join(job.path, job.outputs.find(p => p.includes('/arch/'))), 'utf8');
  assert.ok(spec.raw.includes('[' + spec.id + '-PROJECT]'));
  assert.ok(spec.raw.includes('## ' + marker + ' — '));
  assert.ok(architecture.includes('[' + spec.id + '-PROJECT]'));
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
  const tab = name => page.getByRole('tab', { name, exact: true });
  await page.getByRole('heading', {name:'Agent sandbox'}).waitFor();
  await page.getByRole('button',{name:'Kanban',exact:true}).click();
  await button('Review existing project').click();
  assert.equal(await tab('Project init').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('aside').getByRole('button', { name: 'Agents', exact: true }).count(), 0);
  assert.deepEqual(await page.getByRole('tablist', { name: 'Configuration' }).getByRole('tab').allTextContents(),
    ['General', 'Agents', 'Project init']);
  await tab('Project init').press('ArrowRight');
  await page.getByLabel('Agent conversations').selectOption('fr');
  await tab('General').press('ArrowRight');
  await button('Agent files').click();
  await button('Edit Spec analyst').waitFor();
  await snapshot(page, 'agents');
  await tab('Agents').press('Home');
  assert.equal(await page.getByLabel('Agent conversations').inputValue(), 'fr');
  await tab('General').press('End');
  await page.getByLabel('Classify notes.md', { exact: true }).selectOption('specs');
  await tab('General').click();
  await button('Save configuration').click();
  await page.getByRole('status').filter({ hasText: 'Configuration saved' }).waitFor();
  await page.reload();
  await button('Configuration').click();
  assert.equal(await tab('General').getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByLabel('Agent conversations').inputValue(), 'fr');
  await tab('Project init').click();
  assert.equal(await page.getByLabel('Classify notes.md', { exact: true }).inputValue(), 'specs');
  // DV-335 · Project init owns discovery settings, including unsaved edits.
  const init = page.getByRole('tabpanel', { name: 'Project init' });
  const heading = { name: 'Configure the project analyst', exact: true };
  assert.equal(await init.getByRole('heading', heading).count(), 1);
  await init.getByText('Manage Codex models', { exact: true }).waitFor();
  const modelChoice = init.getByLabel('Codex model', { exact: true });
  const effort = init.getByLabel('Analysis reasoning effort', { exact: true });
  await modelChoice.selectOption('gpt-6.2-sol');
  await effort.selectOption('high');
  await tab('Agents').click();
  await button('Agent files').waitFor();
  assert.equal(await page.getByRole('heading', heading).count(), 0);
  await tab('Project init').click();
  assert.equal(await effort.inputValue(), 'high');
  assert.equal(await modelChoice.inputValue(), 'gpt-6.2-sol');
  await button('Save analyst settings').click();
  await page.getByText('Analyst settings saved', { exact: true }).waitFor();
  await page.reload();
  await button('Configuration').click();
  await tab('Project init').click();
  assert.equal(await effort.inputValue(), 'high');
  assert.equal(await modelChoice.inputValue(), 'gpt-6.2-sol');
  await snapshot(page, 'project-init');
  await button('Review analysis').click();
  const history = page.getByRole('checkbox', { name: 'Include Git history' });
  assert.equal(await history.isChecked(), true);
  await history.uncheck();
  assert.equal(await page.getByLabel('Reasoning effort', { exact: true }).inputValue(), 'high');
  assert.equal(existsSync(lab.seen), false);
  await button('Start analysis').click();
  await page.getByText('Analysis complete', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByText(/Customers see the nearest tax amount/).first().waitFor();
  await button('Consolidate findings').click();
  // DV-339 · the review describes the exact scope sent on the next run.
  const access = page.getByRole('checkbox', { name: /Allow Codex to search and read/ });
  assert.equal(await access.isChecked(), true);
  const review = page.getByRole('dialog');
  await review.getByText(/original selection and revisions/).waitFor();
  assert.match(await review.textContent(), /read_source/);
  await access.uncheck();
  assert.doesNotMatch(await review.textContent(), /read_source/);
  assert.match(await review.textContent(), /Keep architecture, tests, conflicts and gaps empty/);
  await button('Cancel').click();
  assert.ok(!(await lab.read()).job.history);
  assert.equal((await lab.read()).job.model, 'gpt-6.2-sol');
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
  assert.match(before.find(c => c.input.phase === 'synthesis').instructions, /reconcile/i);
  assert.equal(before.at(-1).input.phase, 'functional');
  assert.match(before.at(-1).instructions, /observable/i);
  assert.deepEqual(before.at(-1).input.evidence, [{ id: 1, observation: 'Round the tax. | tax.js:1' }]);
  assert.notEqual(before[0].instructions, before.at(-1).instructions);
  assert.equal(first.measurements.candidates, 4);
  assert.equal(first.measurements.located, 1);
  assert.equal(first.measurements.calls, before.length);
  assert.ok(first.measurements.providerMs > 0);
  const output = (job, part) => readFileSync(join(job.path, job.outputs.find(p => p.includes(part))), 'utf8');
  const spec = output(first, '/specs/');
  assert.equal(spec.match(/^## \[REQ-/gm).length, 1);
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

test('DV-331 · reuse saved observations at the original revision without reading the updated checkout', linux, async t => {
  const lab = await configured(t);
  const { read, post, git, seen } = lab;
  const calls = () => readFileSync(seen, 'utf8').trim().split('\n').map(s => JSON.parse(s));
  const output = (job, part) => readFileSync(join(job.path, job.outputs.find(p => p.includes(part))), 'utf8');
  await post('run', await read(), { model });
  const first = await waiting(read, s => s.job?.state !== 'running');
  assert.equal(first.job.state, 'completed', first.job.reason);
  const before = calls().length;
  const spec = output(first.job, '/specs/');
  assert.match(spec, /Customers see the nearest tax amount/);
  assert.doesNotMatch(spec, /Call helper|Unit test/);
  assert.equal(spec.match(/^## \[REQ-/gm).length, 1);
  const trace = parse(output(first.job, '/trace/'));
  assert.equal(trace.observations.length, 4);
  assert.deepEqual(trace.observations.map(o => o.requirements.length), [1, 1, 0, 0]);
  assert.ok(calls().at(-1).input.evidence.every(e => !e.observation.includes('Unit test')));
  lab.put('tax.js', '// New checkout content');
  lab.save();
  assert.notEqual(git('rev-parse', 'HEAD'), first.job.head);
  const guest = await connectViewer(lab, lab.daemon);
  const next = await read();
  assert.equal((await guest('/v1/discovery', message({ action: 'consolidate', model }, next.revision))).status, 403);
  await post('consolidate', next, { model: 'gpt-6.2-sol', effort: 'medium' });
  const { job } = await waiting(read, s => s.job?.state !== 'running');
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(job.head, first.job.head);
  assert.notEqual(job.path, first.job.path);
  assert.equal(job.sourceAudit, first.job.branch);
  assert.equal(output(first.job, '/specs/'), spec);
  assert.equal(job.consolidation.requirements, 1);
  assert.equal(job.measurements.calls, 1);
  assert.equal(calls().length, before + 1);
  const last = calls().at(-1);
  assert.equal(last.model, 'gpt-6.2-sol');
  assert.equal(last.input.phase, 'functional');
  assert.doesNotMatch(JSON.stringify(last.input), /New checkout content|export function/);
});

test('DV-331 · pause and resume the functional pass without resending code', linux, async t => {
  const lab = await configured(t, 'pause-functional');
  await lab.post('run', await lab.read(), { model });
  const active = await waiting(lab.read, s => s.job.phase === 'functional' || s.job.state !== 'running');
  assert.equal(active.job.phase, 'functional');
  await waiting(async () => readFileSync(lab.seen, 'utf8').includes('"phase":"functional"'), Boolean);
  await lab.post('stop', active);
  const paused = await waiting(lab.read, s => s.job.state === 'paused');
  await lab.post('resume', paused);
  const { job } = await waiting(lab.read, s => s.job.state !== 'running');
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(job.consolidation.requirements, 1);
  assert.equal(job.measurements.calls, 3);
});

async function olderAnalysis(t) {
  const { DatabaseSync } = await import('node:sqlite');
  const { legacyAuditPrompts } = await import('../dist/packages/core/audit-prompt.js');
  const { digest } = await import('../dist/packages/core/board.js');
  const lab = await configured(t, 'audit-locations');
  await lab.post('run', await lab.read(), { model });
  const first = await waiting(lab.read, s => s.job.state === 'completed');
  lab.daemon.child.kill();
  await lab.daemon.closed;
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const checkpoint = JSON.parse(db.prepare('SELECT checkpoint FROM project_discovery').get().checkpoint);
  const old = checkpoint.job;
  old.promptHash = digest(JSON.stringify(legacyAuditPrompts(old.languages, false)));
  old.state = 'paused';
  delete old.numbered;
  delete old.documents;
  delete old.consolidation;
  delete old.summary;
  delete checkpoint.saved;
  checkpoint.reports = Object.fromEntries(Object.entries(checkpoint.reports).slice(0, old.batches));
  const { unlinkSync } = await import('node:fs');
  for (const file of old.outputs) unlinkSync(join(old.path, file));
  old.outputs = [];
  db.prepare('UPDATE project_discovery SET checkpoint=?').run(JSON.stringify(checkpoint));
  db.close();
  const worker = await lab.start(['--offline']);
  const owner = await connectViewer(lab, worker, ['--allow-spec']);
  const get = async () => (await owner('/v1/discovery')).json();
  const send = async (action, data) => assert.equal((await owner('/v1/discovery', message({ action, model, ...(action === 'resume' && { effort: null }) }, data.revision))).status, 200);
  await send('resume', await get());
  const original = await waiting(get, s => s.job.state !== 'running');
  assert.equal(original.job.state, 'completed', original.job.reason);
  assert.equal(original.job.consolidation, undefined);
  const spec = join(first.job.path, first.job.outputs.find(p => p.includes('/specs/')));
  assert.equal(readFileSync(spec, 'utf8').match(/^## \[REQ-/gm).length, 4);
  return { lab, owner, send, get, original, spec };
}

test('DV-331 · an older analysis keeps its original prompt and can consolidate its citation map after restart', linux, async t => {
  const { send, get, original, spec } = await olderAnalysis(t);
  await send('consolidate', original);
  const { job } = await waiting(get, s => s.job.state !== 'running');
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(job.measurements.located, 1);
  assert.equal(job.consolidation.requirements, 1);
  assert.notEqual(job.path, original.job.path);
  assert.equal(readFileSync(spec, 'utf8').match(/^## \[REQ-/gm).length, 4);
});

test('DV-334 · project init edits affect the next analysis and keep a paused prompt bound', linux, async t => {
  const lab = await configured(t, 'wait');
  const { read, post, owner, seen } = lab;
  const guest = await connectViewer(lab, lab.daemon);
  const original = await read();
  const first = 'Write observable scenarios for the cashier.';
  const second = 'Describe tax rules for the accountant.';
  const body = brief => message({ action: 'save_prompt', brief }, original.revision);
  assert.equal((await guest('/v1/discovery', body(first))).status, 403);
  assert.equal((await owner('/v1/discovery', body('   '))).ok, false);
  assert.equal((await owner('/v1/discovery', body('x'.repeat(12001)))).ok, false);
  const saved = await post('save_prompt', original, { brief: first });
  assert.equal(saved.brief, first);
  assert.equal(readFileSync(join(lab.repo, '.vibe/agents/project_init.agent.md'), 'utf8'), first);
  assert.equal((await owner('/v1/discovery', body(second))).status, 409);
  assert.equal(existsSync(seen), false);
  await post('run', saved, { model });
  await waiting(async () => existsSync(seen), Boolean);
  const running = await read();
  assert.ok(running.pinned.reading.includes(first));
  await post('stop', running);
  const paused = await waiting(read, s => s.job.state === 'paused');
  const changed = await post('save_prompt', paused, { brief: second });
  assert.ok(changed.pinned.reading.includes(first));
  await post('resume', changed);
  const done = await waiting(read, s => s.job.state !== 'running');
  assert.equal(done.job.state, 'completed', done.job.reason);
  const calls = () => readFileSync(seen, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.ok(calls().every(call => call.instructions.includes(first) && !call.instructions.includes(second)));
  await post('consolidate', done, { model });
  const result = await waiting(read, s => s.job.state !== 'running');
  assert.equal(result.job.state, 'completed', result.job.reason);
  assert.equal(calls().at(-1).instructions, result.pinned.functional);
  assert.ok(result.pinned.functional.includes(second));
});

test('DV-334 · inspect phase prompts and edit discovery separately in Project init', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const lab = await configured(t);
  const { browser, snapshot } = await browserLab(t, 'AG-334');
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await button('Configuration').click();
  await page.getByRole('tab', { name: 'Project init' }).click();
  await button('Analyst instructions').click();
  const editor = page.getByLabel('Project instructions', { exact: true });
  assert.match(await editor.inputValue(), /product analyst/);
  await editor.fill('Group outcomes by customer journey.');
  await button('Consolidation').click();
  await page.getByText(/Functional consolidation phase/).first().waitFor();
  await snapshot(page, 'instructions');
  await button('Save instructions').click();
  await page.getByText('Instructions saved', { exact: true }).waitFor();
  await page.reload();
  await button('Configuration').click();
  await page.getByRole('tab', { name: 'Project init' }).click();
  await button('Analyst instructions').click();
  assert.equal(await editor.inputValue(), 'Group outcomes by customer journey.');
  await button('Restore default').click();
  assert.match(await editor.inputValue(), /product analyst/);
  await button('Cancel').click();
  assert.equal((await lab.read()).brief, 'Group outcomes by customer journey.');
  assert.equal(existsSync(lab.seen), false);
});

test('DV-336 · read only the registered draft with its original observations and citation warnings', linux, async t => {
  const { lab, owner, original, spec } = await olderAnalysis(t);
  const route = '/v1/discovery/specs';
  const before = readFileSync(lab.seen, 'utf8');
  const response = await owner(route);
  assert.equal(response.status, 200);
  const { draft } = await response.json();
  assert.equal(draft.branch, original.job.branch);
  assert.equal(draft.head, original.job.head);
  assert.equal(draft.functional, false);
  assert.equal(draft.entries.length, 4);
  assert.equal(draft.entries.filter(e => e.unlocated).length, 3);
  assert.equal(draft.entries[0].source, 'tax.js:1');
  assert.match(draft.entries[0].id, /^REQ-AUDIT[A-Z0-9]+-1$/);
  assert.equal((await owner(route, { method: 'POST' })).status, 403);
  const { renameSync } = await import('node:fs');
  renameSync(spec, spec + '.saved');
  symlinkSync(spec + '.saved', spec);
  assert.equal((await owner(route)).status, 409);
  assert.equal(readFileSync(lab.seen, 'utf8'), before);
});

test('DV-336 · browse draft sources, then functional areas, without changing project specs', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const { lab, owner, send, get, original } = await olderAnalysis(t);
  const { browser, snapshot } = await browserLab(t, 'AG-336');
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  const open = async () => {
    await page.goto(lab.invoke(['view', '--allow-spec']).url);
    await button('Specs').click();
  };
  await open();
  const search = page.getByRole('searchbox', { name: 'Search draft' });
  await search.waitFor();
  await page.getByText('SPEC-AUDIT-' + original.job.branch.split('-').at(-1).toUpperCase(), { exact: true }).waitFor();
  await button('Expand other').click();
  await page.getByTitle('other/tax.js', { exact: true }).click();
  await page.getByText('Wrong path.', { exact: true }).waitFor();
  assert.equal(await page.getByText('Round the tax.', { exact: true }).count(), 0);
  await search.fill('tax.js:99');
  await page.getByText('Wrong line.', { exact: true }).waitFor();
  await search.fill('missing citation');
  await page.getByText('Missing citation.', { exact: true }).waitFor();
  const marker = await page.locator('article code').first().innerText();
  await search.fill(marker);
  assert.equal(await page.locator('article').count(), 1);
  assert.equal((await (await owner('/v1/specs')).json()).specs.length, 0);
  await search.clear();
  await snapshot(page, 'sources');
  // Simulate a large result without sending any extra agent turns.
  const endpoint = '**/v1/discovery/specs';
  await page.route(endpoint, async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.draft.entries = Array.from({ length: 7880 }, (_, i) => ({
      id: 'REQ-DEMO-' + (i + 1), area: '', source: 'app/components/tax.js:' + (i + 1), title: 'Row ' + (i + 1)
    }));
    await route.fulfill({ json });
  });
  await button('Kanban').click();
  await button('Specs').click();
  await button('Next').click();
  await page.getByText('Row 31', { exact: true }).waitFor();
  assert.equal(await page.locator('article').count(), 30);
  await search.fill('REQ-DEMO-7880');
  await page.getByText('Row 7880', { exact: true }).waitFor();
  await page.unroute(endpoint);
  await send('consolidate', original);
  const { job } = await waiting(get, s => s.job.state !== 'running');
  assert.equal(job.state, 'completed', job.reason);
  const before = readFileSync(lab.seen, 'utf8');
  const { specsIn } = await import('./specs.mjs');
  specsIn(join(lab.repo, '.vibe'));
  assert.equal((await (await owner('/v1/specs')).json()).specs.length, 4);
  await button('Kanban').click();
  await button('Specs').click();
  const reader = page.getByRole('region', { name: 'Specification reader' });
  await reader.waitFor();
  await button('Analysis draft').click();
  await button('Billing').click();
  await page.getByText('Customers see the nearest tax amount.', { exact: true }).waitFor();
  await page.getByText('tax.js:1', { exact: true }).waitFor();
  await snapshot(page, 'functional');
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await button('Project specs').click();
  await reader.waitFor();
  assert.equal((await (await owner('/v1/specs')).json()).specs.length, 4);
  assert.equal(readFileSync(lab.seen, 'utf8'), before);
});

test('DV-337 · preserve the prompt digest for earlier three-phase checkpoints', async () => {
  const { pinnedPrompts } = await import('../dist/packages/core/audit.js');
  const job = { languages: { chat: 'fr', code: 'en' }, history: true,
    promptHash: 'bea75a630acb760915fbcaa2fce2131f00e06253fbfc9df594dea956c290170d' };
  assert.match(pinnedPrompts({ job, brief: 'Analyze.' }).functional, /Functional consolidation phase/);
});

test('DV-337 · phase edits stay isolated and apply only to new jobs', linux, async t => {
  const lab = await configured(t, 'wait');
  const { post, read, owner, seen } = lab;
  const initial = await read();
  const brief = 'Group by journey.';
  const parts = { role: 'Act as an analyst for a shop.', reading: 'Read receipts.', synthesis: 'Compare tax rates.',
    functional: 'Group refunds by payer.\n---\nKeep disputes separate.' };
  const save = edits => message({ action: 'save_prompt', brief, parts: edits }, initial.revision);
  const guest = await connectViewer(lab, lab.daemon);
  assert.equal((await guest('/v1/discovery', save(parts))).status, 403);
  for (const invalid of [{ role: ' ' }, { functional: 'x'.repeat(12001) }, { other: 'invalid' }, { reading: 4 }]) {
    assert.equal((await owner('/v1/discovery', save({ ...parts, ...invalid }))).ok, false);
  }
  const state = await post('save_prompt', initial, { brief, parts });
  assert.deepEqual((await read()).parts, parts);
  assert.equal((await owner('/v1/discovery', save(parts))).status, 409);
  assert.equal(existsSync(seen), false);
  await post('run', state, { model });
  await waiting(async () => existsSync(seen), Boolean);
  await post('stop', await read());
  const paused = await waiting(read, s => s.job.state === 'paused');
  const next = { ...parts, functional: 'Group by purchase.' };
  const edited = await post('save_prompt', paused, { brief, parts: { functional: next.functional } });
  assert.deepEqual(edited.parts, next);
  assert.deepEqual(edited.pinned, paused.pinned);
  await post('resume', edited);
  const done = await waiting(read, s => s.job.state !== 'running');
  assert.equal(done.job.state, 'completed', done.job.reason);
  const calls = () => readFileSync(seen, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  for (const { instructions, input } of calls()) {
    assert.equal(instructions, done.pinned[input.phase]);
    assert.ok(instructions.includes(parts.role) && instructions.includes(parts[input.phase]));
    assert.ok(instructions.includes(parts.functional) === (input.phase === 'functional'));
    assert.match(instructions, /Never run commands/);
  }
  assert.match(done.pinned.reading, /path:line/);
  assert.match(done.pinned.functional, /Use only supplied numeric IDs/);
  await post('consolidate', done, { model });
  const result = await waiting(read, s => s.job.state !== 'running');
  assert.equal(result.job.state, 'completed', result.job.reason);
  assert.equal(calls().at(-1).instructions, result.pinned.functional);
  assert.ok(result.pinned.functional.includes(next.functional));
  assert.equal(result.pinned.reading, done.pinned.reading);
  assert.equal(result.pinned.synthesis, done.pinned.synthesis);
});

test('DV-337 / DV-338 · edit phase prompts, reopen immediately and save another section', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const lab = await configured(t);
  const { browser, snapshot } = await browserLab(t, 'AG-337');
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  const editor = page.getByRole('dialog').locator('textarea');
  async function open() {
    await button('Configuration').click();
    await page.getByRole('tab', { name: 'Project init' }).click();
    await button('Analyst instructions').click();
    await button('Consolidation').click();
  }
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await open();
  assert.equal(await editor.count(), 1);
  const original = await editor.inputValue();
  const updated = 'Combine outcomes by customer goal.';
  await editor.fill(updated + '\n');
  await button('Shared role').click();
  await editor.fill('Review customer purchases.');
  await button('Reading').click();
  assert.match(await editor.inputValue(), /Inspect every/);
  await button('Comparison').click();
  assert.match(await editor.inputValue(), /Reconcile/);
  await button('Consolidation').click();
  assert.equal(await editor.inputValue(), updated + '\n');
  await button('Preview full prompt').click();
  const preview = await page.getByRole('dialog').locator('pre').textContent();
  assert.match(preview, /Review customer purchases/);
  assert.ok(preview.includes(updated) && !preview.includes(original));
  assert.ok(preview.includes(updated + '\n\nUse exactly one plain line'));
  assert.match(preview, /Use only supplied numeric IDs/);
  await button('Edit instructions').click();
  await snapshot(page, 'phase');
  await button('Save instructions').click();
  await page.getByText('Instructions saved', { exact: true }).waitFor();
  await button('Analyst instructions').click();
  await button('Shared role').click();
  assert.equal(await editor.inputValue(), 'Review customer purchases.');
  await button('Consolidation').click();
  assert.equal(await editor.inputValue(), updated);
  await button('Preview full prompt').click();
  assert.equal(await page.getByRole('dialog').locator('pre').textContent(), preview);
  await button('Project instructions').click();
  await editor.fill('Keep sales and refunds separate.');
  await button('Save instructions').click();
  await page.getByText('Instructions saved', { exact: true }).waitFor();
  assert.equal((await lab.read()).brief, 'Keep sales and refunds separate.');
  await page.reload();
  await open();
  assert.equal(await editor.inputValue(), updated);
  await button('Restore default').click();
  assert.equal(await editor.inputValue(), original);
  await button('Shared role').click();
  assert.equal(await editor.inputValue(), 'Review customer purchases.');
  await button('Cancel').click();
  assert.equal((await lab.read()).parts.functional, updated);
  assert.equal(existsSync(lab.seen), false);
});

test('DV-339 · every phase can inspect eligible native tests at the original commit', linux, async t => {
  const { read, post, put, save } = await configured(t, 'audit-tools');
  const selected = await post('save', await read(), { chat: 'fr', code: 'fr', omit: ['notes.md'], links: [] });
  const result = () => waiting(read, s => s.job?.state !== 'running');
  await post('run', selected, { model, sources: true });
  const first = await result();
  assert.equal(first.job.state, 'completed', first.job.reason);
  put('test/tax.test.js', 'newer checkout');
  save();
  const live = await read();
  assert.ok(live.savedPaths.includes('test/tax.test.js'));
  assert.ok(!live.savedPaths.includes('notes.md'));
  await post('consolidate', live, { model, sources: true });
  const { job } = await result();
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(job.head, first.job.head);
  assert.match(job.summary.tests, /no assertion/);
  const tickets = job.outputs.filter(p => p.endsWith('/ticket.md'));
  assert.equal(tickets.length, 1);
  const ticket = readFileSync(join(job.path, tickets[0]), 'utf8');
  assert.match(ticket, /rounding boundary/);
  assert.match(ticket, /Billing needs an assertion/);
});

test('DV-339 · explicitly reopen omitted test paths for one consolidation only', linux, async t => {
  const { read, post, put, save, owner } = await configured(t, 'audit-recheck');
  const path = 'test/older.test.js';
  put(path, 'original assertion');
  save();
  const selected = await post('save', await read(), { chat: 'en', code: 'en', omit: [path, 'notes.md'], links: [] });
  const result = () => waiting(read, s => s.job?.state !== 'running');
  await post('run', selected, { model });
  assert.equal((await result()).job.state, 'completed');
  put(path, 'newer checkout');
  save();
  const live = await read();
  assert.ok(live.omittedPaths.includes(path));
  assert.ok(!live.omittedPaths.includes('.env'));
  for (const [sources, reopen] of [[false, [path]], [true, ['.env']], [true, ['../file']]]) {
    const response = await owner('/v1/discovery', message({ action: 'consolidate', model, sources, reopen }, live.revision));
    assert.equal(response.ok, false);
  }
  await post('consolidate', live, { model, sources: true, reopen: [path] });
  const next = await result();
  assert.equal(next.job.state, 'completed', next.job.reason);
  assert.deepEqual(next.job.reopen, [path]);
  assert.ok(!next.savedPaths.includes(path));
  assert.ok(next.omit.includes(path));
});

test('DV-340 · shared outcomes have one owner with links from subproject documents', linux, async t => {
  const { root, repo, git, put, read, post, owner } = await configured(t, 'audit-modules');
  const lib = join(root, 'client');
  command(root, 'git', ['clone', '-q', repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'client');
  put('backend/package.json', '{}');
  git('add', 'backend/package.json');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Projects');
  const state = await post('select', await read(), { modules: ['client'] });
  await post('run', state, { model, sources: true });
  const { job } = await waiting(read, s => s.job?.state !== 'running');
  assert.equal(job.state, 'completed', job.reason);
  const docs = [...currentSpecs({ repo, knowledge: join(job.path, '.vibe') }).docs.values()];
  assert.equal(docs.length, 3);
  const index = docs.find(d => !d.parent);
  const client = docs.find(d => d.title === 'client');
  assert.equal(client.parent, index.id);
  assert.ok(index.body.includes(client.file.split('/').pop()));
  assert.equal(client.requirements.length, 1);
  assert.match(client.requirements[0].title, /print receipts/);
  assert.equal(index.requirements.length, 1);
  assert.ok(client.body.includes('[' + index.requirements[0].id + '-'));
  assert.equal(docs.find(d => d.title === 'backend').requirements.length, 0);
  const { draft } = await (await owner('/v1/discovery/specs')).json();
  assert.equal(draft.entries.length, 2);
  assert.equal(draft.entries.find(e => e.area === 'Printing').document, 'client');
  writeFileSync(join(job.path, '.vibe', client.file), client.raw + 'tampered');
  assert.equal((await owner('/v1/discovery/specs')).status, 409);
});

test('DV-341 · preview only a reviewed app, interact and send the isolated browser result', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const { put, git, owner, read, post, repo } = await configured(t, 'audit-web');
  put('client/index.html', `<input id="name"><button onclick="document.querySelector('p').textContent='Hello '+document.querySelector('input').value">OK</button><p></p>
    <script>fetch('https://example.invalid/').catch(()=>document.body.insertAdjacentHTML('beforeend','<b id="offline">Offline confirmed</b>'))</script>`);
  git('add', 'client/index.html');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'App');
  const state = await read();
  for (const [sources, app] of [[false, 'client/index.html'], [true, '../index.html'], [true, 'unknown/index.html']]) {
    const response = await owner('/v1/discovery', message({ action: 'run', model, sources, app }, state.revision));
    assert.equal(response.ok, false);
  }
  put('client/index.html', '<p>Dirty</p>');
  const live = await read();
  await post('run', live, { model, sources: true, app: 'client/index.html' });
  const { job } = await waiting(read, s => s.job?.state !== 'running', 30000);
  assert.equal(job.state, 'completed', job.reason);
  assert.equal(job.app, 'client/index.html');
  assert.equal(readFileSync(join(repo, 'client/index.html'), 'utf8'), '<p>Dirty</p>');
});

test('DV-341 · browser recipes reject external targets and scripts', linux, async () => {
  const { recipe } = await import('../dist/packages/core/audit-browser.js');
  for (const args of [{path:'//example.org'}, {path:'/\\example.org'}, {path:'file:///etc/hosts'},
    {path:'/', command:'echo'}, {path:'/', steps:[{ action:'evaluate', selector:'body' }]}]) {
    assert.throws(() => recipe(args), /./);
  }
});

test('DV-341 · extra build inputs require consent and still exclude private paths and tests', linux, async () => {
  const { buildInput } = await import('../dist/packages/core/audit-browser.js');
  const file = { path: 'src/session.ts', oid: 'x', bytes: 42, kind: 'source', excluded: 'private' };
  assert.equal(buildInput(file, false), false);
  assert.equal(buildInput(file, true), true);
  assert.equal(buildInput({ ...file, excluded: 'omitted' }, true), true);
  const logo = { ...file, path: 'web/public/assets/brand.webp', excluded: 'binary' };
  assert.equal(buildInput(logo, true), true);
  assert.equal(buildInput(logo, false), false);
  assert.equal(buildInput({ ...logo, path: 'uploads/photo.jpg' }, true), false);
  for (const patch of [{path:'secrets.ts'}, {path:'.env'}, {kind:'tests'}, {excluded:'link'}, {path:'data.json'}]) {
    assert.equal(buildInput({ ...file, ...patch }, true), false);
  }
});

test('DV-341 · cancellation interrupts a browser waiting for a missing element', { ...browserOptions, ...(linux.skip && linux) }, async () => {
  const { previewApp } = await import('../dist/packages/core/audit-browser.js');
  const files = [{ path: 'index.html', oid: 'a', kind: 'source', module: '' }];
  const stop = new AbortController();
  const result = previewApp('/tmp', {files}, 'index.html', { path: '/', steps: [{action:'wait', selector:'#missing'}] },
    () => '<p>Waiting</p>', stop.signal);
  setTimeout(() => stop.abort(), 650);
  await assert.rejects(result, { name: 'AbortError' });
});

test('DV-342 · number hierarchical agent proposals and keep complete markers in every reference', linux, async t => {
  const { read, post, owner, repo } = await configured(t,'audit-names');
  const run = async action => {
    await post(action, await read(), {model, sources:true});
    const {job} = await waiting(read,s=>s.job.state !== 'running');
    assert.equal(job.state,'completed',job.reason);
    const raw = part => job.outputs.filter(p=>p.includes(part)).map(p=>readFileSync(join(job.path,p),'utf8')).join('\n');
    const spec = raw('/specs/');
    assert.match(spec,/\[SPEC-\d{4}-DEVICE-MANAGEMENT\.FIRMWARE-UPDATE\]/);
    assert.match(spec,/\[SPEC-\d{4}-DEVICE-MANAGEMENT\]/);
    const marker = '[REQ-0001-DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY]';
    assert.ok(spec.includes('## '+marker+' — '));
    assert.ok(raw('/arch/').includes(marker));
    assert.ok(raw('/trace/').includes(marker));
    const tree = currentSpecs({repo,knowledge:join(job.path,'.vibe')});
    assert.ok(tree.owners.has('REQ-0001'));
    const {draft} = await (await owner('/v1/discovery/specs')).json();
    assert.equal(draft.entries[0].id,marker.slice(1,-1));
    return draft.id;
  };
  assert.equal(await run('run'),await run('consolidate'));
});

test('DV-342 · search a copied marker in the draft and read its complete path', { ...browserOptions, ...(linux.skip && linux) }, async t=>{
  const lab = await configured(t,'audit-names');
  await lab.post('run',await lab.read(),{model});
  const result=await waiting(lab.read,s=>s.job.state !== 'running');
  assert.equal(result.job.state,'completed');
  const { browser }=await browserLab(t,'AG-342');
  const page=await browser.newPage({viewport:{width:390,height:810}});
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await page.getByRole('button',{name:'Specs',exact:true}).click();
  const marker='[REQ-0001-DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY]';
  const reader=page.locator('.draft-specs');
  await reader.getByText(marker,{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({width:1280,height:900});
  const search=page.getByRole('searchbox',{name:'Search draft'});
  await search.fill(marker);
  await reader.getByText('Installation stops on low battery.',{exact:true}).waitFor();
  await search.fill('REQ-0001');
  assert.equal(await reader.locator('article').count(),1);
});

test('DV-344 · first owner view and Agents share local sandbox settings',browserOptions,async t=>{
  const lab=project(t);
  lab.invoke(['init','--apply']);
  await lab.start(['--offline']);
  const {browser,snapshot}=await browserLab(t,'AG-344');
  const page=await browser.newPage({viewport:{width:1250,height:850}});
  page.setDefaultTimeout(4500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const title=page.getByRole('heading',{name:'Agent sandbox'});
  await title.waitFor();
  await snapshot(page,'sandbox');
  const extra=join(lab.root,'toolchain');
  mkdirSync(extra);
  await page.getByLabel('Additional directories').fill(extra);
  await page.getByRole('button',{name:'Save sandbox'}).click();
  await page.getByText('Sandbox saved',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Agents',exact:true}).click();
  await page.getByText('Agent sandbox',{exact:true}).first().click();
  assert.equal(await page.getByLabel('Additional directories').inputValue(),extra);
  assert.ok(!readFileSync(join(lab.repo,'.vibe/project.yaml'),'utf8').includes(extra));
});

for (const mode of ['outline','outline-empty']) test('DV-345 · discover architecture before requirements · '+mode,linux,async t=>{
  const lab=await configured(t,mode);
  const scope=await (await lab.owner('/v1/sandbox')).json();
  const response=await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  assert.equal(response.status,200);
  const review=await lab.read();
  await lab.post('run',review,{model,sources:true,outline:true});
  const {job}=await waiting(lab.read,s=>s.job.state!=='running');
  if (mode==='outline-empty') {
    assert.equal(job.state,'paused');
    assert.match(job.reason,/requirements/i);
    assert.deepEqual(job.outputs,[]);
    return;
  }
  assert.equal(job.state,'completed',job.reason);
  assert.equal(job.measurements.calls,2);
  const contents=kind=>job.outputs.filter(f=>f.includes(kind)).map(f=>readFileSync(join(job.path,f),'utf8')).join('\n');
  const spec=contents('/specs/');
  assert.match(spec,/REQ-0001-BILLING:CALCULATE/);
  assert.match(spec,/REQ-0002-BILLING:CALCULATE.ROUND/);
  const arch=contents('/arch/');
  assert.match(arch,/sequenceDiagram/);
  assert.match(arch,/POST \/tax/);
  assert.match(arch,/REQ-0002-BILLING:CALCULATE.ROUND/);
  const {draft}=await (await lab.owner('/v1/discovery/specs')).json();
  assert.equal(draft.entries.length,2);
  assert.equal(draft.entries[1].source,'tax.js:1');
  assert.equal(lab.git('status','--porcelain','--','tax.js'),'');
});

test('DV-345 · first launch reviews full access and opens the generated hierarchy', { ...browserOptions, ...(linux.skip && linux) }, async t => {
  const lab=await configured(t,'outline');
  const {browser:instance,snapshot}=await browserLab(t,'AG-345');
  const page=await instance.newPage({viewport:{width:1280,height:940}});
  page.setDefaultTimeout(7500);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await click('Save sandbox');
  await page.getByText('Sandbox saved',{exact:true}).waitFor();
  await click('Review analysis');
  assert.equal(await page.getByLabel('Analyze the full worktree with sandboxed commands').isChecked(),true);
  await page.getByText(/including files outside the inventory filters/).waitFor();
  assert.equal((await lab.read()).job,undefined);
  await click('Start analysis');
  await page.getByRole('heading',{name:'Analysis complete'}).waitFor();
  assert.equal((await lab.read()).job.outline,true);
  await click('Specs');
  await page.getByText(/Customers see rounded tax/).first().waitFor();
  await click('BILLING');
  await click('Calculate');
  assert.equal(await page.locator('.draft-specs .spec-caption > code').first().textContent(),'[SPEC-0002-BILLING]');
  await page.getByRole('heading',{name:'Round',exact:true}).waitFor();
  await snapshot(page,'hierarchy');
});

for (const mode of ['outline-retry','outline-upgrade','outline-diagram']) {
  test('DV-346 · resume a rejected report safely · '+mode,linux,async t=>{
    const lab=await configured(t,mode);
    const scope=await (await lab.owner('/v1/sandbox')).json();
    assert.equal((await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision))).status,200);
    const sol='gpt-6.2-sol';
    await lab.post('run',await lab.read(),{model:sol,sources:true,outline:true});
    const {job}=await waiting(lab.read,s=>s.job.state!=='running');
    assert.equal(job.state,'paused');
    assert.doesNotMatch(job.reason,/Unverified model text/);
    if (mode==='outline-retry') {
      assert.equal(job.lastToolCalls,1);
      assert.match(job.reason,/tax\.js:999/);
      assert.match(job.reason,/1–1/);
    }
    if (mode==='outline-diagram') return assert.match(job.reason,/diagram/i);
    assert.match(job.reason,mode==='outline-retry'?/source line.*1/i:/no main requirements/i);
    lab.daemon.child.kill();
    await lab.daemon.closed;
    if (mode==='outline-upgrade') {
      const {DatabaseSync}=await import('node:sqlite');
      const {legacyOutlinePrompts}=await import('../dist/packages/core/audit-prompt.js');
      const {commitGuide}=await import('../dist/packages/core/commit-guide.js');
      const {digest}=await import('../dist/packages/core/board.js');
      const db=new DatabaseSync(join(lab.home,'runtime/runtime.sqlite'));
      const c=JSON.parse(db.prepare('SELECT checkpoint FROM project_discovery').get().checkpoint);
      delete c.job.structuredOutline;
      delete c.job.outlineRetry;
      c.job.promptHash=digest(JSON.stringify(legacyOutlinePrompts(c.job.languages,c.brief,c.parts.role,commitGuide)));
      db.prepare('UPDATE project_discovery SET checkpoint=?').run(JSON.stringify(c));
      db.close();
    }
    const worker=await lab.start(['--offline']);
    const owner=await connectViewer(lab,worker,['--allow-spec']);
    const read=async()=> (await owner('/v1/discovery')).json();
    const paused=await read();
    assert.equal(paused.job.state,'paused');
    assert.equal(paused.job.measurements.calls,mode==='outline-retry'?2:1);
    if (mode==='outline-upgrade' && !browserOptions.skip) {
      const {browser,snapshot}=await browserLab(t,'AG-346');
      const page=await browser.newPage();
      page.setDefaultTimeout(5000);
      await page.goto(lab.invoke(['view','--allow-spec']).url);
      const click=name=>page.getByRole('button',{name,exact:true}).click();
      await click('View paused analysis');
      await click('Resume analysis');
      const dialog=page.getByRole('dialog');
      await dialog.getByText(/structured requirements/i).waitFor();
      assert.equal((await read()).job.measurements.calls,1);
      await snapshot(page,'resume');
      await dialog.getByLabel('Reasoning effort').selectOption('high');
      await click('Continue analysis');
      await page.getByRole('heading',{name:'Analysis complete'}).waitFor();
    } else {
      assert.equal((await owner('/v1/discovery',message({action:'resume',model:sol,effort:'high'},paused.revision))).status,200);
    }
    const {job:finished}=await waiting(read,s=>s.job.state!=='running');
    assert.equal(finished.state,'completed',finished.reason);
    assert.equal(finished.structuredOutline,true);
    assert.equal(finished.path,job.path);
    assert.equal(finished.branch,job.branch);
    assert.equal(finished.measurements.calls,3);
    assert.equal(finished.outlineRetry,undefined);
    assert.equal((await (await owner('/v1/discovery/specs')).json()).draft.entries.length,2);
  });
}

// [SPEC-DOCREV-001] [REQ-DOCREV-001] [REQ-DOCREV-002]
test('DV-348 · documentation tools and technical tree connect a requirement to its design', {...browserOptions,...(linux.skip && linux)}, async t=>{
  const lab=await configured(t,'outline');
  lab.put('.vibe/docs/specs/tax.md','---\nid: SPEC-TAX-001\nrevision: 1\nstatus: draft\ntitle: Tax\n---\n# Tax\n\n## [REQ-TAX-001] — Calculate tax\nRound to cents.');
  lab.put('.vibe/docs/arch/service.md','# Invoice service\n## API contract\nUses [SPEC-TAX-001] and [REQ-TAX-001].\n### Rounding\nUse cents.\n## Other\nUnrelated.');
  lab.put('.vibe/docs/specs/total.md','---\nid: SPEC-TOTAL-002\nrevision: 1\nstatus: draft\ntitle: Total\n---\n# Total\nSee [REQ-TAX-001](tax.md).');
  const docs=(...args)=>lab.invoke(['docs',...args]);
  assert.deepEqual(docs('links','SPEC-TOTAL-002').requirements,['REQ-TAX-001']);
  assert.deepEqual(docs('links','REQ-TAX-001').specs,['SPEC-TAX-001','SPEC-TOTAL-002']);
  assert.equal(docs('list').specs[0].id,'SPEC-TAX-001');
  assert.match(docs('show','REQ-TAX-001').text,/Round to cents/);
  assert.deepEqual(docs('links','SPEC-TAX-001').requirements,['REQ-TAX-001']);
  assert.equal(docs('links','[REQ-TAX-001]').spec,'SPEC-TAX-001');
  assert.equal(docs('links','REQ-TAX-001').technical[0].title,'API contract');
  assert.deepEqual(docs('check').unresolved,[]);
  const {browser}=await browserLab(t,'AG-348');
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(4500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await page.getByText('Documentation',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Technical',exact:true}).click();
  await page.getByRole('button',{name:'API contract',exact:true}).click();
  await page.getByText('Use cents.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Unrelated.',{exact:true}).count(),0);
  assert.ok(!existsSync(lab.seen));
});

async function outlined(t,mode='outline') {
  const lab=await configured(t,mode);
  const scope=await (await lab.owner('/v1/sandbox')).json();
  await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  await lab.post('run',await lab.read(),{model,sources:true,outline:true});
  const first=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(first.job.state,'completed',first.job.reason);
  return {...lab,first,ready:()=>waiting(lab.read,s=>!s.job.reviewing)};
}

// [SPEC-DOCREV-001] [REQ-DOCREV-003] [REQ-DOCREV-004]
test('DV-348 · analyst checks its work, amends the private commit and validates only the exact clean candidate',linux,async t=>{
  const lab=await outlined(t);
  const {job}=lab.first;
  const git=(...args)=>lab.git('-C',job.path,...args);
  const guest=await connectViewer(lab,lab.daemon);
  const ask=(state,feedback='')=>({action:'review_docs',candidate:state.job.review?.candidate ?? null,feedback});
  assert.equal((await guest('/v1/discovery',message(ask(lab.first),lab.first.revision))).status,403);
  await lab.post('review_docs',lab.first,ask(lab.first));
  const first=await lab.ready();
  const sha=first.job.review?.candidate;
  assert.ok(sha,first.job.reviewError);
  assert.equal(git('rev-parse','HEAD'),sha);
  assert.equal(git('rev-parse','HEAD^'),job.head);
  assert.equal(git('status','--porcelain'),'');
  assert.ok(!JSON.stringify(first).includes('private-fixture-'));
  const correction=ask(first,'Explain the rounding rule');
  await lab.post('review_docs',first,correction);
  const second=await lab.ready();
  const next=second.job.review.candidate;
  assert.notEqual(next,sha,second.job.reviewError);
  assert.equal(git('rev-parse','HEAD^'),job.head);
  assert.equal(lab.git('rev-parse','HEAD'),job.head);
  assert.equal(second.job.review.history.length,2);
  assert.ok(JSON.stringify(await (await lab.owner('/v1/discovery/technical')).json()).includes('Round only once'));
  assert.equal((await lab.owner('/v1/discovery/specs')).status,200);
  const approve=(actor,rev,candidate)=>actor('/v1/discovery',message({action:'validate_docs',candidate},rev));
  assert.equal((await approve(guest,second.revision,next)).status,403);
  assert.equal((await approve(lab.owner,first.revision,sha)).status,409);
  assert.notEqual((await approve(lab.owner,second.revision,sha)).status,200);
  writeFileSync(join(job.path,'tax.js'),'Changed');
  assert.notEqual((await approve(lab.owner,second.revision,next)).status,200);
  git('restore','tax.js');
  const current=await lab.read();
  const validated=await lab.post('validate_docs',current,{candidate:next});
  assert.equal(validated.job.review.validated,next);
  assert.equal(git('rev-parse','HEAD'),next);
  assert.equal(lab.git('rev-parse','HEAD'),job.head);
  lab.daemon.child.kill();
  await lab.daemon.closed;
  const restarted=await lab.start(['--offline']);
  const owner=await connectViewer(lab,restarted,['--allow-spec']);
  assert.equal((await (await owner('/v1/discovery')).json()).job.review.validated,next);
});

test('DV-348 · a model claim without a documentation check cannot create a commit',linux,async t=>{
  const lab=await outlined(t,'outline-unchecked');
  await lab.post('review_docs',lab.first,{candidate:null,feedback:''});
  const {job}=await lab.ready();
  assert.match(job.reviewError,/check/i);
  assert.equal(job.review,undefined);
  assert.equal(lab.git('-C',job.path,'rev-parse','HEAD'),job.head);
});

test('DV-348 · Project init keeps owner decisions beside the exact documentation commit', {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await outlined(t);
  const {browser,snapshot}=await browserLab(t,'AG-348');
  const page=await browser.newPage({viewport:{width:1280,height:940}});
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const button=name=>page.getByRole('button',{name,exact:true});
  await button('Configuration').click();
  await page.getByText('Project init',{exact:true}).first().click();
  await button('Validate documentation').click();
  await page.getByText('Documentation validated',{exact:true}).waitFor();
  await page.getByLabel('Message to the project analyst').fill('When is tax rounded?');
  await button('Ask a question').click();
  await page.getByText('Tax is rounded once.',{exact:true}).first().waitFor();
  await page.getByText('Documentation validated',{exact:true}).waitFor();
  await page.getByLabel('Message to the project analyst').fill('Explain the rounding rule');
  await button('Request changes').click();
  await page.getByText('Previous revisions',{exact:true}).waitFor();
  await page.getByText('Explain the rounding rule',{exact:true}).first().waitFor();
  await button('Technical').click();
  await page.getByRole('button',{name:/Round only once/}).first().click();
  await button('Configuration').click();
  await page.getByText('Project init',{exact:true}).first().click();
  await button('Validate documentation').click();
  await page.getByText('Documentation validated',{exact:true}).waitFor();
  await snapshot(page,'validated');
  assert.equal(lab.git('rev-parse','HEAD'),lab.first.job.head);
});

test('DV-348 · a malformed spec edit is rejected before the Git commit',linux,async t=>{
  const lab=await outlined(t,'outline-bad-doc');
  const original=lab.first.job;
  await lab.post('review_docs',lab.first,{candidate:null,feedback:''});
  const {job}=await lab.ready();
  assert.ok(job.reviewError);
  assert.equal(job.review,undefined);
  assert.equal(lab.git('-C',job.path,'rev-parse','HEAD'),original.head);
  assert.equal((await lab.owner('/v1/discovery/specs')).status,200);
});

test('DV-349 · first-run and effective sandbox prompts explain documentation commands',linux,async t=>{
  const lab=await outlined(t);
  const reads=readFileSync(lab.seen,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  for (const prompt of [...reads.map(row=>row.instructions),...['agent.md','project_init.agent.md'].map(f=>readFileSync(join(lab.repo,'.vibe/agents',f),'utf8'))]){
    for (const cmd of ['list','show','links','check']) assert.ok(prompt.includes('dotvibe docs '+cmd),cmd);
  }
});

test('DV-349 · teach new custom analyses and preserve earlier pinned full-worktree instructions',async ()=>{
  const {pinnedPrompts}=await import('../dist/packages/core/audit.js');
  const {outlinePrompts,defaultParts}=await import('../dist/packages/core/audit-prompt.js');
  const {commitGuide}=await import('../dist/packages/core/commit-guide.js');
  const brief='Custom focus.';
  const job={outline:true,structuredOutline:true,languages:{chat:'fr',code:'en'},
    promptHash:'cdd4bbc3b6dd879de04ce1e4f92e58c22c9fefa905296201c7f13a1127bb8437'};
  assert.doesNotMatch(pinnedPrompts({job,brief}).reading,/dotvibe docs list/);
  const updated=outlinePrompts(job.languages,brief,defaultParts.role,commitGuide);
  assert.match(updated.reading,/Custom focus\./);
  assert.match(updated.functional,/dotvibe docs list/);
});

// [DV-AGT-01] [REQ-WS-002] [REQ-WS-004]
test('DV-350 · resume an empty overview through the bundled Codex tool host',linux,async t=>{
  const lab=await configured(t,'outline-bridge');
  const scope=await (await lab.owner('/v1/sandbox')).json();
  await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  const sol='gpt-6.2-sol';
  await lab.post('run',await lab.read(),{model:sol,sources:true,outline:true});
  const paused=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(paused.job.state,'paused');
  assert.equal(paused.job.lastToolCalls,0);
  assert.match(paused.job.reason,/no main requirements/);
  const host=join(lab.home,'codex-code-mode-host');
  writeFileSync(host,'#!/usr/bin/node\nconsole.log("bridge");\n',{mode:0o700});
  const {codexProgram,openCodex}=await import('../dist/packages/core/codex-process.js');
  const program=codexProgram({repo:lab.repo,knowledge:join(lab.repo,'.vibe')},lab.home,sol,true);
  await lab.post('resume',paused,{model:sol,effort:'high'});
  const {job}=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(job.state,'completed',job.reason);
  assert.equal(job.branch,paused.job.branch);
  assert.equal(job.path,paused.job.path);
  assert.equal(job.lastToolCalls,1);
  assert.equal(job.measurements.calls,3);
  writeFileSync(host,'#!/usr/bin/node\nconsole.log("replaced");\n');
  assert.throws(()=>openCodex(program,[],true),e=>e.code==='reviewChanged');
});

// [DV-UI-03] [REQ-WS-002]
test('DV-351 · keep scope, prompts and paths readable on desktop and phone', { ...browserOptions, ...(linux.skip && linux) }, async t=>{
  const lab=await configured(t,'outline-bridge');
  const {browser,snapshot}=await browserLab(t,'IT-351');
  const page=await browser.newPage({viewport:{width:1280,height:740}});
  page.setDefaultTimeout(6000);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await click('Save sandbox');
  await page.getByText('Sandbox saved',{exact:true}).waitFor();
  await click('Review analysis');
  const dialog=page.getByRole('dialog');
  const box=dialog.getByRole('checkbox',{name:/Analyze the full worktree/});
  await box.waitFor();
  for(const width of [1280,360]){
    await page.setViewportSize({width,height:740});
    await snapshot(page,'scope-'+width);
    const layout=await box.evaluate(el=>{
      const range=document.createRange();
      range.selectNodeContents(el.labels[0].lastChild);
      const text=range.getClientRects()[0], check=el.getBoundingClientRect();
      return {inline:check.right<text.left && check.top<text.bottom && check.bottom>text.top};
    });
    assert.ok(layout.inline,'Place checkbox next to the first line of its label');
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
    const prompt=dialog.locator('details').filter({hasText:'Architecture and main requirements'}).first();
    await prompt.locator('summary').click();
    assert.equal(await prompt.locator('p').evaluate(p=>getComputedStyle(p).whiteSpace),'pre-wrap');
    await prompt.locator('summary').click();
  }
  await dialog.getByText('Analyze the full worktree with sandboxed commands').click();
  assert.equal(await box.isChecked(),false);
  await click('Cancel');
  assert.equal((await lab.read()).job,undefined);
  await page.setViewportSize({width:1280,height:740});
  await click('Review analysis');
  await box.check();
  await click('Start analysis');
  await page.getByRole('heading',{name:'Analysis paused'}).locator('svg.audit-paused').waitFor();
  await page.getByRole('alert').filter({hasText:'No project tools were called'}).scrollIntoViewIfNeeded();
  await snapshot(page,'paused');
});

// [REQ-WS-002] [REQ-WS-004]
for (const mode of ['outline-filtered','outline-check-location']) {
  test('DV-352 · verify pinned citations independently from content filtering · '+mode,linux,async t=>{
    const lab=await configured(t,mode);
    lab.put('tax.js','export const tax = price => Math.round(price / 5);\nconst password = fixtureVariable;\n');
    lab.save();
    const scope=await (await lab.owner('/v1/sandbox')).json();
    await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
    await lab.post('run',await lab.read(),{model,sources:true,outline:true});
    const {job}=await waiting(lab.read,s=>s.job.state!=='running');
    assert.equal(job.state,'completed',job.reason);
    const {draft}=await (await lab.owner('/v1/discovery/specs')).json();
    assert.deepEqual(draft.entries.map(e=>e.source),['tax.js:1','tax.js:1']);
    assert.doesNotMatch(readFileSync(lab.seen,'utf8'),/fixtureVariable/);
  });
}

test('DV-352 · match only pinned text files and exact worktree prefixes',linux,async t=>{
  const {checkoutCitations}=await import('../dist/packages/core/audit.js');
  const lab=project(t);
  lab.put('tax.js','first\r\nsecond\r\n\r\n');
  lab.put('docs/empty.md','');
  lab.put('docs/binary.md','data\0hidden');
  lab.save();
  const {inventory}=await import('../dist/packages/core/inventory.js');
  const scope=inventory({repo:lab.repo,knowledge:join(lab.repo,'.vibe')});
  lab.put('tax.js','local edits');
  const path=join(lab.root,'work tree');
  const {check,verify}=checkoutCitations(lab.repo,scope,path);
  assert.equal(verify(path+'/tax.js',2,1),'tax.js:2');
  assert.equal(verify('/workspace/./tax.js',2,1),'tax.js:2');
  assert.deepEqual(check('tax.js',3),{file:'tax.js',lines:3,valid:true});
  for (const file of ['../tax.js',path+'-other/tax.js','/workspace/../tax.js','docs/empty.md',
    'docs/binary.md','.env','/etc/passwd','folder/tax.js','not-a-file']) {
    assert.deepEqual(check(file,1),{valid:false});
    assert.throws(()=>verify(file,1,1),e=>e.code==='outlineFile' && !e.message.includes(file));
  }
  for(const n of [0,-1,4,1.1]) assert.equal(check('tax.js',n).valid,false);
});

test('DV-352 · resume an older rejected overview without reconnecting or replacing the branch',
  {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await configured(t,'outline-old-location');
  const scope=await (await lab.owner('/v1/sandbox')).json();
  await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  await lab.post('run',await lab.read(),{model,sources:true,outline:true});
  const {job}=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(job.state,'paused');
  lab.daemon.child.kill();
  await lab.daemon.closed;
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(lab.home,'runtime/runtime.sqlite'));
  const c=JSON.parse(db.prepare('SELECT checkpoint FROM project_discovery').get().checkpoint);
  const old=JSON.parse(readFileSync('locales/en-US.json','utf8'))['error.outlineLocation']+' 1';
  c.job.reason=c.job.outlineRetry.reason=old;
  db.prepare('UPDATE project_discovery SET checkpoint=?').run(JSON.stringify(c));
  db.close();
  const worker=await lab.start(['--offline']);
  const owner=await connectViewer(lab,worker,['--allow-spec']);
  const {browser,snapshot}=await browserLab(t,'IT-352');
  const page=await browser.newPage();
  page.setDefaultTimeout(5500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('View paused analysis');
  await page.getByRole('alert').filter({hasText:'The analyst responded'}).scrollIntoViewIfNeeded();
  await snapshot(page,'previous-report');
  await click('Resume analysis');
  assert.equal((await (await owner('/v1/discovery')).json()).job.measurements.calls,1);
  await click('Continue analysis');
  await page.getByRole('heading',{name:'Analysis complete'}).waitFor();
  const done=(await (await owner('/v1/discovery')).json()).job;
  assert.equal(done.path,job.path);
  assert.equal(done.branch,job.branch);
  const calls=readFileSync(lab.seen,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(calls.length,3);
  assert.match(calls[1].input.retry,/check_source_location/);
  assert.equal(calls[2].input.retry,undefined);
});

// [REQ-WS-004]
test('DV-353 · preflight names with the same limits and normalization as submitted groups',async ()=>{
  const {checkNames}=await import('../dist/packages/core/outline.js');
  const parent='BILLING:CALCULATE-'.padEnd(49,'A');
  assert.deepEqual(checkNames([{name:'X'.repeat(28)}],parent),{valid:true});
  assert.match(checkNames([{name:'X'.repeat(29)}],parent).reason,/28/);
  assert.match(checkNames([{name:'Round Tax'},{name:'round_tax'}],parent).reason,/duplicate/i);
  assert.match(checkNames([{name:'Round.Total'}],parent).reason,/format/i);
  assert.match(checkNames([{domain:'BILLING',name:'PAY.TAX'}]).reason,/format/i);
  assert.match(checkNames([{domain:'BILLING',name:'X'.repeat(71)}]).reason,/78/);
  assert.equal(checkNames([{domain:'BILLING',name:'PAY'},{domain:'CART',name:'PAY'}]).valid,true);
  for(const rows of [null,[null],[{}],[{name:5}]]) assert.equal(checkNames(rows).valid,false);
});

test('DV-353 · guide a single rejected group without resending the overview or saved siblings',linux,async t=>{
  const lab=await configured(t,'outline-names');
  const scope=await (await lab.owner('/v1/sandbox')).json();
  await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  await lab.post('run',await lab.read(),{model,sources:true,outline:true});
  const paused=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(paused.job.state,'paused');
  assert.match(paused.job.reason,/length.*2.*29.*28/i);
  assert.doesNotMatch(paused.job.reason,/XXXXX/);
  assert.equal(paused.job.consolidation.done,1);
  await lab.post('resume',paused,{});
  const {job}=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(job.state,'completed',job.reason);
  assert.equal(job.branch,paused.job.branch);
  const calls=readFileSync(lab.seen,'utf8').trim().split('\n').map(s=>JSON.parse(s).input);
  assert.equal(calls.length,4);
  assert.deepEqual(calls[3].evidence,calls[2].evidence);
  assert.match(calls[0].nameRules,/78/);
  assert.match(calls[2].nameRules,/28/);
  assert.match(calls[3].retry,/check_requirement_names/);
  assert.match(calls[3].nameRules,/28/);
});

test('DV-353 · show saved requirements in an older pause and resume only the unfinished group',
  {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await configured(t,'outline-names');
  const scope=await (await lab.owner('/v1/sandbox')).json();
  await lab.owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision));
  await lab.post('run',await lab.read(),{model,sources:true,outline:true});
  const {job}=await waiting(lab.read,s=>s.job.state!=='running');
  assert.equal(job.state,'paused');
  lab.daemon.child.kill();
  await lab.daemon.closed;
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(lab.home,'runtime/runtime.sqlite'));
  const c=JSON.parse(db.prepare('SELECT checkpoint FROM project_discovery').get().checkpoint);
  c.job.reason=c.job.outlineRetry.reason=JSON.parse(readFileSync('locales/en-US.json','utf8'))['error.outlineName']+' 2';
  c.job.consolidation.requirements=c.job.measurements.candidates=c.job.measurements.located=0;
  db.prepare('UPDATE project_discovery SET checkpoint=?').run(JSON.stringify(c));
  db.close();
  const worker=await lab.start(['--offline']);
  const owner=await connectViewer(lab,worker,['--allow-spec']);
  const {browser,snapshot}=await browserLab(t,'IT-353');
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('View paused analysis');
  await page.getByText('Groups reviewed · 1 / 2').waitFor();
  await page.getByText('Main requirements · 2').waitFor();
  await page.getByText('Child requirements · 1').waitFor();
  assert.equal(await page.getByText('Functional requirements · 0').count(),0);
  await page.getByRole('alert').filter({hasText:/saved.*item 2/i}).scrollIntoViewIfNeeded();
  await snapshot(page,'counts');
  await click('Resume analysis');
  assert.equal((await (await owner('/v1/discovery')).json()).job.measurements.calls,3);
  await click('Continue analysis');
  await page.getByRole('heading',{name:'Analysis complete'}).waitFor();
  const done=(await (await owner('/v1/discovery')).json()).job;
  assert.equal(done.path,job.path);
  assert.equal(done.measurements.calls,4);
  assert.equal(done.consolidation.requirements,4);
});

// [REQ-DOCREV-005]
test('DV-354 · define requirements once in the domain with a short title and separate behavior',linux,async t=>{
  const lab=await outlined(t);
  const {job}=lab.first;
  const read=id=>readFileSync(join(job.path,'.vibe',job.documents.find(d=>d.id.startsWith(id+'-')).file),'utf8');
  assert.match(read('SPEC-0002'),/^## \[REQ-0002-BILLING:CALCULATE.ROUND\] — Round\n\nBilling · Customers see rounded tax\./m);
  assert.doesNotMatch(read('SPEC-0001'),/^## \[REQ-/m);
  const {draft}=await (await lab.owner('/v1/discovery/specs')).json();
  assert.equal(draft.entries[1].heading,'Round');
  assert.equal(draft.entries[1].title,'Customers see rounded tax.');
  assert.equal(draft.domains.BILLING,'SPEC-0002');
  const {requirementHeading}=await import('../dist/packages/core/markers.js');
  assert.equal(requirementHeading('REQ-0080-ACCESS:LOGIN.SIGN-IN-WITH-SHARED-PASSWORD'),'Sign in with shared password');
  assert.equal(requirementHeading('REQ-0001-D:A-B-C-D-E-F-G-H-I-J-K').split(' ').length,10);
});

test('DV-354 · organize architecture by module and preserve requirement links without one chapter per rule',linux,async t=>{
  const lab=await outlined(t,'outline-technical');
  const {job}=lab.first;
  const arch=readFileSync(join(job.path,job.outputs.find(f=>f.includes('/arch/audit-'))),'utf8');
  assert.doesNotMatch(arch,/^## \[REQ-/m);
  assert.match(arch,/^## Users and context/m);
  assert.equal(arch.match(/^## Tax service$/gm)?.length, 1);
  assert.match(arch, /Owns tax quotes\.[\s\S]*### Rates[\s\S]*#### Half cents[\s\S]*## Checkout/);
  assert.match(arch,/^#### Half cents/m);
  assert.match(arch,/\[REQ-0002-BILLING:CALCULATE.ROUND\] tax.js:1/);
  const calls=readFileSync(lab.seen,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  assert.match(calls[0].instructions,/flowchart/);
  assert.match(calls[1].instructions,/module heading/);
  const {documentation}=await import('../dist/packages/core/documentation.js');
  const docs=documentation(join(job.path,'.vibe'));
  assert.deepEqual(docs.query('check'),{unresolved:[],withoutDesign:[]});
  assert.ok(docs.query('links','REQ-0002').technical.some(s=>s.text.includes('Round once')));
});

test('DV-354 · navigate local SVG blocks and inspect sequences without running project markup',
  {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await outlined(t,'outline-technical');
  const {browser,snapshot}=await browserLab(t,'IT-354');
  const page=await browser.newPage({viewport:{width:1360,height:940}});
  page.setDefaultTimeout(7500);
  const remote=[];
  page.on('request',req=>{if(/^https?:/.test(req.url()) && new URL(req.url()).hostname!=='127.0.0.1') remote.push(req.url());});
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Technical');
  await page.getByRole('img',{name:'Flow diagram'}).waitFor();
  await page.getByRole('img',{name:'Sequence diagram'}).waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('figure img')].every(i=>i.naturalWidth>0));
  await snapshot(page,'system');
  await page.getByRole('button',{name:'Enlarge diagram'}).last().click();
  await page.getByRole('dialog').getByRole('img').waitFor();
  await page.keyboard.press('Escape');
  await click('Open section Tax service');
  await page.getByText('Owns tax quotes.',{exact:true}).waitFor();
  await page.getByText('Round once.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('img',{name:'Flow diagram'}).count(),0);
  await page.getByText('1.2.2.1',{exact:true}).first().waitFor();
  assert.deepEqual(remote,[]);
  assert.equal((await lab.read()).job.measurements.calls,2);
});

test('DV-354 · retain old draft sources and display a sequence ahead of the long implementation notes',
  {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await outlined(t);
  const {browser}=await browserLab(t,'IT-354-legacy');
  const page=await browser.newPage({viewport:{width:1140,height:860}});
  page.setDefaultTimeout(4900);
  const source=['# [SPEC-0001-PROJECT] Architecture','','Draft from abc. Requires human review.','',
    '[SPEC-0002-ACCESS]','','The operator opens a session. [web/app.py:1, lib/auth.py:3]','',
    'Implementation notes go here.','','```mermaid','sequenceDiagram','Browser->>Server: Login','```','',
    '## [REQ-0001-ACCESS:OPEN-SESSION] A long outcome','','[SPEC-0002-ACCESS] web/app.py:1','',
    'Verify the session.','','```mermaid','flowchart LR','click A "https://example.invalid"','```','',
    '## [REQ-0002-ACCESS:OPEN-SESSION.USER] Another outcome','','[SPEC-0002-ACCESS] web/app.py:3','',
    'Parent [REQ-0001-ACCESS:OPEN-SESSION]'].join('\n');
  const lines=source.split('\n');
  const headings=lines.flatMap((line,i)=>line.startsWith('#')?[i]:[]);
  const sections=headings.map((line,i)=>({line,title:lines[line].replace(/^#+ /,''),
    end:headings[i+1]??lines.length,level:i?2:1,ids:[]}));
  await page.route('**/v1/discovery/technical',route=>route.fulfill({json:[{source,sections,file:'docs/arch/audit-X.md',branch:'draft'}]}));
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Technical');
  await page.getByRole('img',{name:'Sequence diagram'}).waitFor();
  const content=await page.locator('.spec-prose').innerText();
  assert.ok(content.indexOf('Enlarge diagram') < content.indexOf('Implementation notes'));
  await click('Open session');
  await page.getByText('Verify the session.',{exact:true}).waitFor();
  assert.equal(await page.locator('.spec-prose img,.spec-prose a').count(),0);
  await click('Source Markdown');
  assert.equal(await page.locator('.spec-source').textContent(),source);
});

// [SPEC-DOCREV-001] [REQ-DOCREV-005] [REQ-WS-004]
test('DV-355 · ship the same worked example for analysis, updates and ticket agents', linux, async t => {
  const lab = await outlined(t);
  await lab.post('review_docs', lab.first, { candidate: null, feedback: '' });
  const result = await lab.ready();
  assert.ok(result.job.review?.candidate, result.job.reviewError);
  const calls = readFileSync(lab.seen, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.ok(calls.length >= 3);
  const guide = readFileSync(join(lab.repo, '.vibe/agents/documentation.md'), 'utf8').trimEnd();
  assert.equal(guide, lab.first.documentationGuide);
  for (const token of ['ten words', 'flowchart LR', 'sequenceDiagram', 'alt ', 'else ', 'Sources:', '[REQ-', '[SPEC-']) {
    assert.ok(guide.includes(token), token);
  }
  const { specInstructions } = await import('../dist/packages/core/clarification.js');
  const knowledge = join(lab.repo, '.vibe');
  const workflow = lab.invoke(['workflow', 'show']);
  const prompts = workflow.profiles.map(agent => specInstructions({knowledge}, agent).instructions);
  for (const prompt of [...prompts, ...Object.values(lab.first.pinned), ...calls.map(c => c.instructions)]) {
    assert.equal(prompt.split(guide).length, 2);
  }
});

// [SPEC-DOCREV-001] [REQ-DOCREV-002] [REQ-DOCREV-005]
test('DV-356 · a saved summary and its detail share one chapter, with raw Markdown intact',
  {...browserOptions,...(linux.skip && linux)},async t=>{
  const lab=await outlined(t);
  const {browser}=await browserLab(t,'IT-356');
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  const source=['# Architecture','','[SPEC-0001-PROJECT]','','## System overview','','```mermaid',
    'flowchart LR',' UI[Checkout] -->|Quote| API[Tax service]','```','','## Tax service','','Owns quotes.',
    '','## Checkout','','Order form.','','## Tax service','','### Rounding','','Round once.'].join('\n');
  const {technicalSections}=await import('../dist/packages/core/technical-sections.js');
  const sections=technicalSections(source,'draft.md');
  await page.route('**/v1/discovery/technical',route=>route.fulfill({json:[{source,sections,file:'docs/arch/audit-X.md',branch:'draft'}]}));
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Technical');
  await click('Open section Tax service');
  await page.getByText('Owns quotes.',{exact:true}).waitFor();
  await page.getByText('Round once.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Order form.',{exact:true}).count(),0);
  await click('Source Markdown');
  assert.equal(await page.locator('pre.spec-source').textContent(),source);
});

// [SPEC-DOCREV-001] [REQ-DOCREV-003] [REQ-DOCREV-004]
test('DV-357 · only the owner can validate the exact unedited draft without calling the analyst',linux,async t=>{
  const lab=await outlined(t,'outline-technical');
  const {job,revision}=lab.first;
  const git=(...args)=>lab.git('-C',job.path,...args);
  const seen=readFileSync(lab.seen,'utf8');
  const original=job.outputs.map(path=>[path,readFileSync(join(job.path,path),'utf8')]);
  const action={action:'validate_docs',candidate:null,draft:job.outputDigest};
  const send=(actor,body)=>actor('/v1/discovery',message(body,revision));
  const guest=await connectViewer(lab,lab.daemon);
  assert.equal((await send(guest,action)).status,403);
  assert.notEqual((await send(lab.owner,{...action,draft:'stale'})).status,200);
  assert.notEqual((await send(lab.owner,{...action,draft:undefined})).status,200);
  const [[file,raw]]=original;
  writeFileSync(join(job.path,file),raw+'extra');
  assert.notEqual((await send(lab.owner,action)).status,200);
  assert.equal(git('rev-parse','HEAD'),job.head);
  writeFileSync(join(job.path,file),raw);
  const state=await lab.post('validate_docs',lab.first,action);
  const sha=git('rev-parse','HEAD');
  assert.equal(state.job.review.validated,sha);
  assert.equal(state.job.review.candidate,sha);
  assert.equal(git('rev-parse','HEAD^'),job.head);
  assert.equal(git('status','--porcelain'),'');
  assert.deepEqual(git('diff','--name-only',job.head,sha).split('\n').sort(),job.outputs.slice().sort());
  for(const [path,content] of original) assert.equal(command(job.path,'git',['show',sha+':'+path]).stdout,content);
  assert.equal(lab.git('rev-parse','HEAD'),job.head);
  assert.equal(readFileSync(lab.seen,'utf8'),seen);
  assert.equal((await send(lab.owner,action)).status,409);
});

test('DV-357 · discuss the draft before a commit, then amend only on request',linux,async t=>{
  const lab=await outlined(t);
  const {job}=lab.first;
  const git=(...args)=>lab.git('-C',job.path,...args);
  const body={candidate:null,question:true,feedback:'When is tax rounded?'};
  const guest=await connectViewer(lab,lab.daemon);
  assert.equal((await guest('/v1/discovery',message({action:'review_docs',...body},lab.first.revision))).status,403);
  await lab.post('review_docs',lab.first,body);
  const first=await lab.ready();
  assert.equal(first.job.reviewError,undefined);
  assert.equal(first.job.review,undefined);
  assert.equal(first.job.discussion[0].reply,'Tax is rounded once.');
  assert.equal(first.job.outputDigest,job.outputDigest);
  assert.equal(git('rev-parse','HEAD'),job.head);
  assert.ok(!JSON.stringify(first).includes('private-fixture-'));
  lab.daemon.child.kill();
  await lab.daemon.closed;
  const daemon=await lab.start(['--offline']);
  const owner=await connectViewer(lab,daemon,['--allow-spec']);
  const read=async()=>await (await owner('/v1/discovery')).json();
  const after=await read();
  assert.deepEqual(after.job.discussion,first.job.discussion);
  const edit={action:'review_docs',candidate:null,feedback:'Explain rounding.'};
  assert.equal((await owner('/v1/discovery',message(edit,after.revision))).status,200);
  const updated=await waiting(read,s=>!s.job.reviewing);
  assert.ok(updated.job.review?.candidate,updated.job.reviewError);
  assert.equal(updated.job.review.validated,undefined);
  assert.equal(updated.job.discussion.length,2);
  assert.equal(updated.job.discussion[1].feedback,edit.feedback);
  assert.equal(git('rev-parse','HEAD^'),job.head);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(lab.git('rev-parse','HEAD'),job.head);
});

test('DV-357 · request a correction as the first authoring turn',linux,async t=>{
  const lab=await outlined(t);
  await lab.post('review_docs',lab.first,{candidate:null,feedback:'Explain rounding.'});
  const state=await lab.ready();
  assert.ok(state.job.review?.candidate,state.job.reviewError);
  assert.ok(JSON.stringify(await (await lab.owner('/v1/discovery/technical')).json()).includes('Round only once'));
  assert.equal(state.job.review.validated,undefined);
});
