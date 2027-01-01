import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { supervisorCli, supervisorSignal } from '../src/codex-cli.js'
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
    assert.equal(args.includes('--no-subagents'), !reuse, 'Only fresh Codex threads accept --no-subagents')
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
  assert.deepEqual(report.items.map(item => item.chatUrl), [build, review, build].map(key => 'codex://threads/' + key))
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

test('answering a supervisor question after delegation does not repeat completed work', async t => {
  const { a, cli, request, script, start, wait, calls } = await setup(t)
  await request('plugins/multi-agent', { enabled: true })
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project' }
  graph.steps[0].instance = 'audit'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const id = crypto.randomUUID()
  await script([
    { id, reply: { action: 'delegate', message: 'Review once.' } },
    { id: crypto.randomUUID(), reply: 'Looks good' },
    { id, reply: { action: 'pause', message: 'Approve?' } },
    { id, reply: { action: 'advance', transition: 'ok', message: 'Approved' } }
  ])
  const paused = await wait((await (await start()).json()).id, 'paused')
  await cli(a, 'stop')
  const path = 'runs/' + paused.id + '/plugins/codex/launch'
  assert.ok((await request(path, { updatedAt: paused.updatedAt, answer: 'Yes' })).ok)
  await wait(paused.id, 'completed')
  assert.equal((await calls()).length, 4)
})

test('interrupted work stays paused and a manual resume cannot bypass login checks', async t => {
  const { a, cli, request, script, start, calls, wait } = await setup(t)
  const id = crypto.randomUUID()
  await script([{ id, delay: true, reply: { action: 'advance', transition: 'ok', message: 'Late' } }])
  const run = await (await start()).json()
  for (let retry = 0; retry < 40; retry++) {
    if ((await (await request('runs/' + run.id)).json()).sessions.primary) break
    await delay(50)
  }
  await cli(a, 'stop')
  const paused = await wait(run.id, 'paused')
  assert.equal(paused.sessions.primary.providerSessionId, id)
  assert.deepEqual(paused.history, [])
  assert.equal((await calls()).length, 1)
  await assert.rejects(cli(a, 'run', 'resume', run.id), /Runs/)
})

test('a step effort override cannot leak into a resumed supervisor with default effort', async t => {
  const { a, request, script, start, preview, wait, calls } = await setup(t)
  const editor = 'plugins/multi-agent'
  await request(editor, { enabled: true })
  const old = await preview()
  const { profiles: [primary] } = await (await request(editor + '/editor')).json()
  const values = { provider: 'codex', model: 'gpt-6-3-astra' }
  assert.ok((await request(editor + '/profiles/project', { ...primary, values })).ok)
  assert.equal((await start(old)).status, 409)
  const graph = example({ 'multi-agent': { effort: 'unsupported' } })
  graph.steps.push({ id: 'check', title: 'Check', instance: 'primary', prompt: 'Check again.' })
  graph.transitions[0].target = 'check'
  graph.transitions.push({ id: 'finish', source: 'check', target: 'end', condition: 'Done', prompt: 'Finish.' })
  const save = () => writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await save()
  assert.match((await (await start()).json()).error, /effort/)
  assert.deepEqual(await calls(), [])
  graph.steps[0].plugins['multi-agent'].effort = 'high'
  await save()
  const id = crypto.randomUUID()
  await script(['ok', 'finish'].map(transition => ({ id, reply: { action: 'advance', transition, message: 'Checked' } })))
  await wait((await (await start()).json()).id, 'completed')
  const [first, second] = await calls()
  assert.ok(first.args.includes('gpt-6.3-astra'))
  assert.ok(first.args.includes('high'))
  assert.ok(second.args.includes('medium'))
})

test('manual supervisor mode withdraws launch revisions and invalidates earlier previews', async t => {
  const { request, preview, start, calls } = await setup(t)
  const editor = 'plugins/multi-agent'
  await request(editor, { enabled: true })
  const { profiles: [supervisor] } = await (await request(editor + '/editor')).json()
  const original = await preview()
  const save = data => request(editor + '/profiles/project', data)
  const manual = await (await save({ ...supervisor, startManually: true })).json()
  assert.equal(manual.startManually, true)
  assert.deepEqual((await (await request('start')).json()).launchers, {})
  assert.equal((await start(original)).status, 409)
  assert.deepEqual(await calls(), [])
  assert.ok((await save({ ...manual, startManually: false })).ok)
  await preview()
})

test('supervisor CLI signals carry control separately from a readable reply', async t => {
  const { a, cli, start, calls, script, wait } = await setup(t)
  const thread = crypto.randomUUID()
  await script([{ id: thread, reply: { action: 'pause', message: 'What should I change?' } }])
  const run = await wait((await (await start()).json()).id, 'paused')
  const [{ prompt }] = await calls()
  assert.doesNotMatch(prompt, /return only a JSON|returning \{"action"/i)
  const ticket = prompt.match(/dotvibe run signal ([0-9a-f-]{36}) pause/)[1]
  assert.equal(run.note, 'What should I change?')
  assert.match(await cli(a, 'run', 'signal', ticket, 'advance', 'ok'), /advance ok/)
  await assert.rejects(cli(a, 'run', 'signal', ticket, 'advance'))
  await assert.rejects(cli(a, 'run', 'signal', ticket, 'pause', 'ok'))
  await assert.rejects(cli(a, 'run', 'signal', ticket, 'delete'))
  assert.equal(JSON.parse(await cli(a, 'run', 'show', run.id)).status, 'paused')
})

test('a chat message containing a decision cannot advance a provider run', async t => {
  const { start, script, wait } = await setup(t)
  const reply = JSON.stringify({ action: 'advance', transition: 'ok', message: 'Pasted decision' })
  await script([{ id: crypto.randomUUID(), reply }])
  const run = await wait((await (await start()).json()).id, 'paused')
  assert.equal(run.history.length, 0)
  assert.match(run.note, /signal/i)
})

test('completed supervisor chat turns refresh a pause and start the next visit exactly once', async t => {
  const { a, cli, start, request, wait, script, calls, chat } = await setup(t)
  const graph = example()
  graph.steps.push({ id: 'check', title: 'Check', instance: 'primary', prompt: 'Check once.' })
  graph.transitions[0].target = 'check'
  graph.transitions.push({ id: 'done', source: 'check', target: 'end', condition: 'Done', prompt: 'Report.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Which change?' } },
    { id, reply: { action: 'pause', message: 'Ready to finish?' } }])
  const first = await wait((await (await start()).json()).id, 'paused')
  const path = 'runs/' + first.id
  const get = async () => (await (await request(path)).json())
  async function until(note) {
    for (let i = 0; i < 50; i++) {
      const run = await get()
      if (run.note === note) return run
      await delay(100)
    }
    assert.fail('Expected ' + note + ', found ' + (await get()).note)
  }
  const reply = await chat(id, (await calls())[0].prompt)
  const finish = await reply('pause', 'Approve the spec?')
  await delay(1200)
  assert.equal((await get()).updatedAt, first.updatedAt)
  await finish()
  const changed = await until('Approve the spec?')
  assert.equal(changed.status, 'paused')
  assert.equal(changed.history.length, 0)
  await cli(a, 'stop')
  await get()
  await (await reply('advance', 'Approved.', { exit: 'ok' }))()
  const next = await until('Ready to finish?')
  assert.equal(next.currentStep, 'check')
  assert.deepEqual(next.history.map(h => h.note), ['Approved.'])
  assert.match((await calls())[1].prompt, /Check once/)
  const stale = await request(path + '/plugins/codex/launch', { updatedAt: changed.updatedAt, answer: 'Yes' })
  assert.equal(stale.status, 409)
  await (await reply('advance', 'Repeat', { exit: 'ok' }))()
  await cli(a, 'stop')
  await get()
  await delay(1300)
  assert.equal((await get()).updatedAt, next.updatedAt)
  assert.equal((await calls()).length, 2)
})

test('interactive continuation ignores unrelated commands and rejects invalid exits', async t => {
  const { start, request, script, wait, chat, calls } = await setup(t)
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Approve?' } }])
  const run = await wait((await (await start()).json()).id, 'paused')
  const get = async () => (await (await request('runs/' + run.id)).json())
  const prompt = (await calls())[0].prompt
  const reply = await chat(id, prompt)
  const other = await chat(crypto.randomUUID(), prompt)
  await (await other('advance', 'Another chat', { exit: 'ok' }))()
  await (await reply(null, 'No command', { pasted: 'dotvibe run signal ' + run.launch.chat.ticket + ' advance ok' }))()
  for (const options of [{ source: crypto.randomUUID() }, { key: crypto.randomUUID() }, { failed: true }]) {
    await (await reply('advance', 'Ignore', { exit: 'ok', ...options }))()
  }
  await delay(1500)
  assert.equal((await get()).updatedAt, run.updatedAt)
  await (await reply('advance', 'Invalid exit', { exit: 'missing' }))()
  await delay(1500)
  const blocked = await get()
  assert.equal(blocked.status, 'paused')
  assert.equal(blocked.history.length, 0)
  assert.match(blocked.note, /Runs/)
  assert.equal((await calls()).length, 1)
})

test('the supervisor can inspect its frozen visit without contacting the daemon or changing progress', async t => {
  const { a, b, cli, start, script, wait, calls, home } = await setup(t)
  const id = crypto.randomUUID()
  await script([{ id, inspect: true, reply: { action: 'pause', message: 'Should I proceed?' } }])
  const run = await wait((await (await start()).json()).id, 'paused')
  await cli(a, 'stop')
  await writeFile(join(a, '.vibe/skills.md'), 'Edited after launch')
  const current = JSON.parse(await cli(a, 'run', 'current', run.id))
  assert.equal(current.step.id, 'review')
  assert.equal(current.step.prompt, 'Check the patch.')
  assert.deepEqual(current.exits.map(exit => exit.id), ['ok'])
  assert.equal(current.visit, 1)
  assert.equal(current.status, 'paused')
  assert.equal(current.folder, a)
  assert.ok(!JSON.stringify(current).includes(id))
  await assert.rejects(cli(b, 'run', 'current', run.id))
  assert.ok((await calls())[0].prompt.includes('dotvibe run current ' + run.id))
  const saved = JSON.parse(await readFile(join(home, 'state/runs', run.projectId, run.id, 'run.json')))
  assert.equal(saved.updatedAt, run.updatedAt)
})

test('a login shell can report a supervisor signal even with startup warnings and another dotvibe on PATH', () => {
  const cli = supervisorCli
  const ticket = crypto.randomUUID()
  const receipt = 'dotvibe signal ' + ticket + ' advance ok'
  const item = {
    command: "/bin/bash -lc '" + cli + ' run signal ' + ticket + " advance ok'",
    status: 'completed', exit_code: 0, aggregated_output: 'Failed to create stream fd: Operation not permitted\n' + receipt + '\n'
  }
  assert.deepEqual(supervisorSignal(item, ticket), { action: 'advance', transition: 'ok' })
  assert.equal(supervisorSignal({ ...item, command: 'echo ' + receipt }, ticket), undefined)
  assert.equal(supervisorSignal({ ...item, command: item.command.replace(cli, '/other/bin/dotvibe') }, ticket), undefined)
  assert.equal(supervisorSignal({ ...item, aggregated_output: receipt + '\n' + receipt }, ticket), undefined)
})

test('a busy supervisor in another folder cannot receive a queued prompt', async t => {
  const { start, request, wait, script, calls, chat, b } = await setup(t)
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Continue?' } }, { id, busy: true }])
  const run = await wait((await (await start()).json()).id, 'paused')
  await chat(id, (await calls())[0].prompt, { cwd: b })
  const response = await request('runs/' + run.id + '/plugins/codex/launch', { updatedAt: run.updatedAt, answer: 'Yes' })
  assert.ok(response.ok)
  const blocked = await wait(run.id, 'paused')
  assert.match(blocked.note, /close.*chat.*resume/i)
  assert.equal((await calls()).length, 2)
  assert.equal(blocked.history.length, 0)
})

test('restarting during a queued turn removes pending instructions and never sends them twice', async t => {
  const { start, a, home, cli, wait, script, calls, chat, request } = await setup(t)
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Continue?' } }, { id, busy: true }])
  const run = await wait((await (await start()).json()).id, 'paused')
  await chat(id, (await calls())[0].prompt)
  const response = await request('runs/' + run.id + '/plugins/codex/launch', { updatedAt: run.updatedAt, answer: 'Yes' })
  assert.ok(response.ok)
  for (let i = 0; i < 50 && (await calls()).length < 3; i++) await delay(100)
  const message = (await calls())[2].args.at(-1)
  const ticket = message.match(/run instructions [0-9a-f-]{36} ([0-9a-f-]{36})/)[1]
  assert.match(await cli(a, 'run', 'instructions', run.id, ticket), /User reply to the paused visit: Yes/)
  // Restore exactly what an abrupt exit before the daemon's cleanup would leave.
  const folder = join(home, 'state/runs', run.projectId, run.id)
  const progress = join(folder, 'run.json')
  const pending = join(folder, 'supervisor-turn.json')
  const before = await Promise.all([readFile(progress), readFile(pending)])
  await cli(a, 'stop')
  await writeFile(progress, before[0])
  await writeFile(pending, before[1])
  const recovered = await wait(run.id, 'paused')
  assert.equal(recovered.history.length, 0)
  assert.equal((await calls()).length, 3)
  await assert.rejects(cli(a, 'run', 'instructions', run.id, ticket))
  await assert.rejects(readFile(pending), { code: 'ENOENT' })
})
