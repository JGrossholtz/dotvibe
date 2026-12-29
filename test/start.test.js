import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'

test('Start validates instructions on disk before showing the prompt', async t => {
  const { connect, a, cli } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const file = path => 'projects/' + id + '/' + path
  const get = () => api(file('start'))
  assert.match((await (await get()).json()).error, /skills.md/)
  const doc = await readFile(new URL('../doc/arch/v1.md', import.meta.url), 'utf8')
  await writeFile(join(a, '.vibe/skills.md'), doc.split('````markdown\n')[1].split('\n````')[0])
  assert.match((await (await get()).json()).error, /AGENT.md/)
  await api(file('agent'), { method: 'PUT', body: JSON.stringify({ value: 'Plan', revision: null }) })
  const response = await get()
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).files, {
    agent: '.vibe/agents/project/AGENT.md', workflow: '.vibe/skills.md'
  })
  await writeFile(join(a, '.vibe/agents/project/AGENT.md'), '')
  assert.match((await (await get()).json()).error, /AGENT.md/)
})
