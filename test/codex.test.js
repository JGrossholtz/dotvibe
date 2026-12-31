import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { workspace } from './setup.js'
import { fakeCodex } from './codex-setup.js'
import { example, prepare } from './plugin-setup.js'
import { serializeWorkflow } from '../src/workflow.js'
import { parseManifest } from '../src/plugin-sources.js'

async function setup(t, plugin = 'codex') {
  const env = await workspace(t, { env: { CODEX_API_KEY: 'unused', OPENAI_API_KEY: 'unused', OPENAI_BASE_URL: 'https://invalid.example' } })
  const { a, b, home, cli, connect } = env
  await cli(a, 'install')
  for (const root of [a, b]) await cli(root, 'init')
  const fake = await fakeCodex(env)
  const { request } = fake
  if (plugin !== 'codex') {
    const dir = join(home, 'catalog', plugin)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'plugin.json'), JSON.stringify({ name: 'Local', version: '1', launcher: 'codex-cli' }))
    await writeFile(join(dir, 'index.cjs'), 'module.exports = () => ({})')
  }
  const enabled = await request('plugins/' + plugin, { enabled: true })
  assert.equal(enabled.status, 200, 'The provider should be available for activation')
  const preview = async () => {
    const data = await (await request('start')).json()
    assert.ok(data.launchers?.[plugin], 'Missing launch option')
    return { revision: data.launchers[plugin], requestId: crypto.randomUUID() }
  }
  const start = async data => request('plugins/' + plugin + '/launch', data ?? await preview())
  async function wait(id, status) {
    const client = await connect()
    for (let retry = 0; retry < 150; retry++) {
      const run = await (await client.api('projects/' + client.id + '/runs/' + id)).json()
      if (run.status !== 'running') {
        assert.equal(run.status, status, run.note)
        return run
      }
      await delay(50)
    }
    assert.fail('Run did not stop')
  }
  return { ...env, ...fake, preview, start, wait }
}

test('launchers cannot select arbitrary executables', () => {
  const parse = launcher => parseManifest(JSON.stringify({ version: '1', name: 'Custom', launcher }), 'custom')
  assert.throws(() => parse('sh'), /manifest/)
  assert.equal(parse('codex-cli').launcher, 'codex-cli')
})

test('an independent Codex CLI integration requires current project approval and reviewed inputs', async t => {
  const { b, a, calls, script, request, preview, start, wait } = await setup(t, 'local')
  await prepare(b)
  const data = await preview()
  assert.equal((await request('plugins/local/launch', data, b)).status, 403)
  await writeFile(join(a, '.vibe/agents/project/AGENT.md'), 'Updated.')
  assert.equal((await start(data)).status, 409)
  await script([{ id: crypto.randomUUID(), reply: { action: 'advance', transition: 'ok', message: 'Done' } }])
  const run = await wait((await (await start()).json()).id, 'completed')
  assert.equal(run.sessions.primary.provider, 'local')
  const current = await preview()
  await request('plugins/local', { enabled: false })
  assert.equal((await start(current)).status, 403)
  assert.equal((await calls()).length, 1)
})

test('only confirmed ChatGPT login can send prompts, including on resume', async t => {
  const { login, start, calls, request, script, wait, preview, a, cli } = await setup(t)
  for (const status of ['Logged in using an API key', 'Unknown', 'Not logged in']) {
    await login(status)
    assert.match((await (await start()).json()).error, /ChatGPT/)
  }
  assert.deepEqual(await calls(), [])
  await login('Logged in using ChatGPT')
  const thread = crypto.randomUUID()
  await script([{ id: thread, reply: { action: 'pause', message: 'Which file?' } }])
  const data = await preview()
  const responses = await Promise.all([start(data), start(data)])
  const first = responses.find(r => r.ok)
  assert.ok(first)
  const { id } = await first.json()
  const paused = await wait(id, 'paused')
  assert.equal(paused.note, 'Which file?')
  assert.equal(paused.sessions.primary.providerSessionId, thread)
  assert.equal((await (await request('runs')).json()).length, 1)
  await cli(a, 'stop')
  const answer = () => request('runs/' + id + '/plugins/codex/launch', { answer: 'Use index.js', updatedAt: paused.updatedAt })
  await login('Logged in using an API key')
  assert.match((await (await answer()).json()).error, /ChatGPT/)
  assert.equal((await calls()).length, 1)
  await login('Logged in using ChatGPT')
  await script([{ id: thread, reply: { action: 'advance', transition: 'ok', message: 'Checked' } }])
  assert.ok((await answer()).ok)
  assert.equal((await wait(id, 'completed')).note, 'Checked')
  const [initial, resumed] = await calls()
  assert.equal(initial.cwd, a)
  assert.match(initial.prompt, /Check the work\./)
  assert.match(initial.prompt, /Check the patch\./)
  assert.ok(initial.args.includes('--json'))
  assert.ok(initial.args.includes('workspace-write'))
  assert.ok(initial.args.some(arg => arg.includes('forced_login_method') && arg.includes('chatgpt')))
  assert.deepEqual(initial.keys, [])
  assert.ok(resumed.args.includes('resume') && resumed.args.includes(thread))
  assert.match(resumed.prompt, /Use index.js/)
  assert.equal((await answer()).ok, false)
})

test('Build → Review → Build keeps distinct threads, frozen settings and per-visit commands', async t => {
  const { a, cli, request, start, preview, wait, script, calls } = await setup(t)
  const editor = 'plugins/multi-agent'
  assert.ok((await request(editor, { enabled: true })).ok)
  const provider = (await (await request('plugins')).json()).find(p => p.id === 'codex')
  assert.equal(provider.source, 'Bundled')
  const model = Object.keys(provider.models)[0]
  assert.ok(model)
  const dev = { name: 'Developer', instructions: 'Only edit tests.', revision: null,
    values: { provider: 'codex', model, effort: 'medium' } }
  const profile = await (await request(editor + '/profiles/dev', dev)).json()
  assert.ok(profile.revision)
  const graph = example({ 'multi-agent': { effort: 'high' } })
  graph.entry = 'build'
  graph.instances.build = { agent: 'dev', name: 'Build' }
  graph.instances.review = { agent: 'dev', name: 'Review' }
  graph.steps[0].instance = 'review'
  graph.steps.push({ id: 'build', title: 'Build', instance: 'build', prompt: 'Prepare patch.' })
  graph.transitions.push(
    { id: 'check', source: 'build', target: 'review', condition: 'First pass', prompt: 'Review.' },
    { id: 'change', source: 'review', target: 'build', condition: 'Fix needed', prompt: 'Send feedback.' },
    { id: 'done', source: 'build', target: 'end', condition: 'Fixed', prompt: 'Finish.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const data = await preview()
  const [main, build, review] = Array.from({ length: 3 }, () => crypto.randomUUID())
  const delegate = message => ({ id: main, reply: { action: 'delegate', message } })
  const advance = transition => ({ id: main, reply: { action: 'advance', transition, message: 'OK' } })
  const turns = [
    delegate('Create the patch'), { id: build, reply: 'Patch ready' }, advance('check'),
    delegate('Check coverage'), { id: review, reply: 'Add test' }, advance('change'),
    delegate('Add test'), { id: build, reply: 'Added test' }, advance('done')
  ]
  await script(turns)
  const { id } = await (await start(data)).json()
  assert.ok(id)
  await request(editor + '/profiles/dev', { ...profile, instructions: 'Changed.', values: { ...dev.values, effort: 'low' } })
  const run = await wait(id, 'completed')
  assert.deepEqual(run.history.map(v => v.stepId), ['build', 'review', 'build'])
  assert.deepEqual(run.sessions.build, { provider: 'codex', providerSessionId: build })
  const log = await calls()
  assert.equal(log.length, 9)
  for (const [i, turn] of turns.entries()) {
    const args = log[i].args
    const reuse = turns.slice(0, i).some(other => other.id === turn.id)
    assert.equal(args.includes('resume'), reuse)
    assert.equal(args.includes(turn.id), reuse)
    assert.ok(!args.includes('--last'))
  }
  assert.match(log[2].prompt, /Patch ready/)
  assert.match(log[7].prompt, /Only edit tests\./)
  assert.match(log[7].prompt, /Add test/)
  assert.doesNotMatch(log[4].prompt, /Create the patch/)
  for (const i of [1, 4, 7]) {
    assert.ok(log[i].args.includes('--model'))
    assert.ok(log[i].args.includes(i === 4 ? 'high' : 'medium'))
  }
  const ids = new Map([[main, crypto.randomUUID()], [build, crypto.randomUUID()], [review, crypto.randomUUID()]])
  await script([...turns.slice(0, 7).map(turn => ({ ...turn, id: ids.get(turn.id) })),
    { id: ids.get(build), error: 'Thread unavailable' }])
  const blocked = await wait((await (await start()).json()).id, 'paused')
  assert.equal(blocked.currentStep, 'build')
  assert.equal(blocked.history.length, 2)
  assert.equal(blocked.sessions.build.providerSessionId, ids.get(build))
  assert.match(blocked.note, /Build/)
  assert.equal((await calls()).length, 17)
  await prepare(a)
  await cli(a, 'stop')
  const report = await (await request('runs/' + id + '/' + editor + '/step-history')).json()
  assert.deepEqual(report.items.map(item => item.command), [build, review, build].map(key => 'codex resume ' + key))
  const another = crypto.randomUUID()
  await script([{ id: another, reply: { action: 'pause', message: 'Question' } }])
  const fresh = await wait((await (await start()).json()).id, 'paused')
  assert.deepEqual(Object.keys(fresh.sessions), ['primary'])
  assert.equal(fresh.sessions.primary.providerSessionId, another)
})

test('failed turns, missing decisions and mismatched resume IDs cannot advance or replace a binding', async t => {
  const { start, script, wait, request, calls } = await setup(t)
  const original = crypto.randomUUID()
  await script([{ id: original, reply: 'No decision' }])
  const paused = await wait((await (await start()).json()).id, 'paused')
  for (const turn of [{ id: original, error: 'Usage limit reached' },
    { id: crypto.randomUUID(), reply: { action: 'advance', transition: 'ok', message: 'Wrong session' } }]) {
    const path = 'runs/' + paused.id
    const { updatedAt } = await (await request(path)).json()
    await script([turn])
    assert.ok((await request(path + '/plugins/codex/launch', { answer: 'Continue', updatedAt })).ok)
    const result = await wait(paused.id, 'paused')
    assert.equal(result.sessions.primary.providerSessionId, original)
    assert.deepEqual(result.history, [])
    assert.match(result.note, turn.error ? /usage limit/i : /session/i)
  }
  assert.equal((await calls()).length, 3)
})
