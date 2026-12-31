import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as runtime from '../src/plugin-runtime.js'
import { pluginContract } from './plugin-contract.js'
import { example } from './plugin-setup.js'

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8')

test('the plugin reference is linked and its generator stays out of npm installs', async () => {
  const pkg = JSON.parse(await read('package.json'))
  assert.ok(pkg.scripts['docs:plugins'], 'Missing docs:plugins command')
  assert.ok(pkg.scripts['docs:plugins:check'], 'Missing docs:plugins:check command')
  for (const list of [pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies]) {
    assert.ok(!list?.jsdoc && !list?.['jsdoc-to-markdown'])
  }
  assert.doesNotMatch(await read('package-lock.json'), /"node_modules\/(jsdoc|jsdoc-to-markdown)"/)
  assert.match(await read('doc/arch/plugins.md'), /\]\(\.\.\/api\/plugins\.md\)/)
})

test('distributed readmes link to repository docs and the package excludes developer files', async () => {
  const [pkg] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--offline', '--ignore-scripts', '--json'], {
    cwd: join(import.meta.dirname, '..'), encoding: 'utf8'
  }))
  const files = pkg.files.map(file => file.path)
  assert.ok(!files.some(path => /^(doc|test)\//.test(path)))
  for (const file of ['readme.md', 'plugins/multi-agent/readme.md']) {
    assert.ok(files.includes(file))
    const markdown = await read(file)
    assert.ok(markdown.includes('https://github.com/JGrossholtz/dotvibe/blob/main/doc/api/plugins.md'))
    assert.doesNotMatch(markdown, /\]\((?:\.\.\/)*doc\//)
    for (const [, path] of markdown.matchAll(/\/main\/(doc\/[^)#]+)/g)) await read(path)
  }
})

test('developer API distinguishes released callbacks, private routes and handler input types', async () => {
  const markdown = await read('doc/api/plugins.md')
  assert.match(markdown, /^# dotvibe plugin API · Unreleased\n/)
  assert.doesNotMatch(markdown, /\/api\/projects\//)
  assert.ok(markdown.includes('](#Request) or [<code>AssignmentRequest</code>]'))
  for (const rule of ['POSIX', 'agents.json', '2 MiB', '512 KiB', 'nonblank `view`']) {
    assert.ok(markdown.includes(rule), 'Missing public constraint ' + rule)
  }
})

test('the reference covers the handler and every operation the daemon dispatches', async () => {
  const markdown = await read('doc/api/plugins.md')
  const sections = markdown.split(/^## /m)
  const released = new Set(['Handler', 'view', 'action', 'command', 'event', 'context'])
  for (const name of ['Handler', ...Object.keys(runtime.operations), ...runtime.assignmentOperations]) {
    const section = sections.find(text => text.startsWith(name + '\n'))
    assert.ok(section, 'Missing plugin API entry for ' + name)
    const since = released.has(name) ? '0.1.0' : 'Unreleased'
    assert.ok(section.includes('**Since** ' + since), name + ' should say ' + since)
    for (const label of ['Since', 'Input', 'Returns', 'Errors']) {
      assert.ok(section.includes('**' + label + '**'), 'Missing ' + label + ' for ' + name)
    }
    assert.match(section, /^```js\n[\s\S]+?\n```$/m, 'Missing example for ' + name)
  }
})

test('the published examples run together as a plugin and preserve manual edits', async t => {
  const markdown = await read('doc/api/plugins.md')
  const blocks = language => [...markdown.matchAll(/^```(js|json)\n([\s\S]+?)\n```$/gm)]
    .filter(match => match[1] === language).map(match => match[2]).join('\n')
  const root = await mkdtemp(join(tmpdir(), 'dotvibe-reference-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = join(root, 'review-kit')
  await mkdir(folder)
  await writeFile(join(folder, 'plugin.json'), blocks('json'))
  await writeFile(join(folder, 'index.cjs'), blocks('js'))
  const { alpha, beta, configure } = await pluginContract(t, folder)
  assert.equal(await alpha.view(), 'Review: No saves')
  await alpha.settings({ heading: 'Status' })
  await alpha.request('agent', { value: 'Check the work.', revision: null })
  assert.equal(await alpha.command('status'), 'agent.saved')
  const value = example({ 'review-kit': { focus: 'Tests' } })
  value.instances.audit = { name: 'Audit', agent: 'reviewer', plugin: 'review-kit' }
  value.steps[0].instance = 'audit'
  value.transitions.push({ id: 'retry', source: 'review', target: 'review', condition: 'Retry', prompt: 'Retry.' })
  await alpha.request('workflow', { value, revision: null })
  assert.equal(await alpha.view(), 'Status: workflow.saved')

  const file = join(alpha.path, '.vibe/agents/reviewer/AGENT.md')
  await alpha.action('create', 'Check the patch.')
  assert.equal(await readFile(file, 'utf8'), 'Check the patch.')
  await alpha.action('update', 'Check the tests.')
  assert.equal(await readFile(file, 'utf8'), 'Check the tests.')
  await writeFile(file, 'Manual edit')
  await alpha.action('update', 'Review again.', 409)
  assert.equal(await readFile(file, 'utf8'), 'Manual edit')
  assert.deepEqual((await alpha.request('start')).context, ['Review kit\nReview — Tests'])
  await beta.action('create', 'Check the patch.', 403)

  const { fields } = await alpha.request('plugins/review-kit/editor')
  assert.equal(fields[0].label, 'Specialty')
  assert.equal(fields[0].stepOverride, true)
  const { notifications } = await alpha.request('plugins/review-kit/notifications')
  assert.equal(notifications[0].stepId, 'review')
  assert.equal(notifications[0].label, 'Tests')
  assert.ok(notifications[0].shape && notifications[0].icon)
  const run = await alpha.begin()
  const first = await alpha.resolve(run.id, 'review')
  assert.equal(first.action, 'create')
  await assert.rejects(alpha.advance(run.id, 'retry'), /bind/i)
  await alpha.bind(run.id, first.instanceId, 'sample', 'audit-id')
  await alpha.runCommand(run.id, 'status', 'Failed')
  await alpha.advance(run.id, 'retry')
  const retry = await alpha.resolve(run.id, 'review')
  assert.equal(retry.action, 'resume')
  assert.equal(retry.providerSessionId, 'audit-id')
  const current = await alpha.request('runs/' + run.id + '/plugins/review-kit/current-step')
  assert.deepEqual(current, { stepId: 'review', visit: 2, text: 'Review focus — Tests' })
  await alpha.pause(run.id)
  await configure({ prefix: 'Checklist' })
  await alpha.resume(run.id)
  const configured = await alpha.request('runs/' + run.id + '/plugins/review-kit/current-step')
  assert.equal(configured.text, 'Checklist — Tests')
  await alpha.runCommand(run.id, 'status', 'Passed')
  await alpha.advance(run.id, 'ok')
  const history = await alpha.request('runs/' + run.id + '/plugins/review-kit/step-history')
  assert.deepEqual(history.items, [
    { visit: 1, stepId: 'review', text: 'Failed' }, { visit: 2, stepId: 'review', text: 'Passed' }
  ])
  assert.equal(await alpha.view(), 'Status: workflow.saved')
  const saved = await alpha.request('plugins/review-kit/profiles/lead', {
    name: 'Lead', instructions: 'Check the work.', revision: null, values: { specialty: 'tests' }
  })
  assert.deepEqual(saved.values, { specialty: 'tests' })
  await beta.request('plugins/review-kit/editor', undefined, 403)
})
