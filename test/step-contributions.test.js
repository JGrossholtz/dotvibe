import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, put } from './plugin-setup.js'
import { parseWorkflow } from '../src/workflow.js'
import { parseManifest } from '../src/plugin-sources.js'

test('marker colors are optional and limited to six-digit RGB values', async () => {
  const base = JSON.parse(await readFile(new URL('../plugins/multi-agent/plugin.json', import.meta.url), 'utf8'))
  const parse = (assignments, doc) => parseManifest(JSON.stringify({
    ...base, assignments: { ...base.assignments, ...assignments },
    stepFields: { doc: 'Reference' }, stepContributions: { doc: { badge: '{value}', ...doc } }
  }), 'custom')
  const plain = { textColor: undefined, supervisorTextColor: undefined }
  assert.equal(parse(plain, {}).assignments.textColor, undefined)
  const colored = parse({ textColor: '#Aa23F0', supervisorTextColor: '#004488' }, { textColor: '#8b3131' })
  assert.equal(colored.assignments.textColor, '#Aa23F0')
  assert.equal(colored.assignments.supervisorTextColor, '#004488')
  assert.equal(colored.stepContributions.doc.textColor, '#8b3131')
  for (const textColor of ['red', '#789', '#abcdef00', '#000000;display:none', 'url(bad)', null, 123456]) {
    assert.throws(() => parse({ textColor }, {}), /manifest/)
    assert.throws(() => parse({ supervisorTextColor: textColor }, {}), /manifest/)
    assert.throws(() => parse({}, { textColor }), /manifest/)
  }
})

test('step decorations reference declared fields and allow only bounded text and path icons', () => {
  const parse = stepContributions => parseManifest(JSON.stringify({
    name: 'Docs', version: '1', stepFields: { doc: 'Reference' }, stepContributions
  }), 'docs')
  const good = { doc: { badge: '{value}', icon: 'M1 2L3 4', prompt: 'Read {value}.' } }
  assert.deepEqual(parse(good).stepContributions, good)
  const above = { doc: { ...good.doc, placement: 'above' } }
  assert.deepEqual(parse(above).stepContributions, above)
  for (const bad of [{ missing: good.doc }, { doc: {} }, { doc: { badge: 5 } },
    { doc: { ...good.doc, placement: 'outside' } }, { doc: { placement: 'above', badge: 'Missing icon' } },
    { doc: { placement: 'above', icon: 'M0 0', prompt: 'Missing label' } },
    { doc: { ...good.doc, icon: '<svg/>' } }, { doc: { prompt: 'a'.repeat(5000) } }]) {
    assert.throws(() => parse(bad), /manifest/)
  }
})

test('only the selected step receives the addition in manual starts and frozen run prompts', async t => {
  const { a, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  async function request(resource, body) {
    const response = await api('projects/' + id + '/' + resource, body && put(body))
    const result = await response.json()
    assert.equal(response.status, 200, result.error)
    return result
  }
  await request('agent', { value: 'Lead', revision: null })
  await request('plugins/notes', { enabled: true })
  const value = example({ notes: { reference: 'Spec {value} & QA' } })
  value.steps.push({ id: 'release', title: 'Review', prompt: 'Publish.', instance: 'primary' })
  value.transitions[0].target = 'release'
  value.transitions.push({ id: 'finish', source: 'release', target: 'end', condition: 'Done', prompt: 'Finish.' })
  await request('workflow', { value, revision: null })
  const source = await readFile(join(a, '.vibe/skills.md'), 'utf8')
  const { revision, stepPrompts } = await request('start')
  assert.equal(stepPrompts.length, 1)
  assert.equal(stepPrompts[0].id, 'review')
  assert.match(stepPrompts[0].text, /Check the result against Spec {value} & QA/)
  const run = JSON.parse(await cli(a, 'run', 'begin', '--revision', revision))
  const locked = await api('projects/' + id + '/plugins/notes', put({ enabled: false }))
  assert.equal(locked.status, 409)
  await cli(a, 'run', 'pause', run.id, 'Update')
  await request('plugins/notes', { enabled: false })
  await cli(a, 'run', 'resume', run.id)
  const snapshot = await request('runs/' + run.id + '/snapshot')
  const frozen = parseWorkflow(snapshot['skills.md'])
  assert.equal(frozen.steps[0].prompt, 'Check the patch.\n\n' + stepPrompts[0].text)
  assert.equal(frozen.steps[1].prompt, 'Publish.')
  assert.equal(snapshot['source.md'], source)
  assert.equal(await readFile(join(a, '.vibe/skills.md'), 'utf8'), source)
  const resolved = JSON.parse(await cli(a, 'run', 'resolve', run.id, 'review'))
  assert.equal(resolved.prompt, frozen.steps[0].prompt)
})
