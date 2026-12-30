import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from './setup.js'

test('configuration accepts only authenticated single-line dialogue language edits', async t => {
  const { root, cli, connect } = await workspace(t)
  await cli(root, 'install')
  const { api } = await connect(root)
  const save = dialogueLanguage => api('configuration', {
    method: 'PUT', body: JSON.stringify({ dialogueLanguage })
  })
  assert.equal((await api('configuration', { headers: {} })).status, 401)
  assert.equal((await api('configuration', { method: 'PUT', headers: {} })).status, 401)
  assert.equal((await save('Español (México)')).status, 200)
  for (const invalid of [null, 123, ['French'], 'English\nExtra line']) {
    assert.equal((await save(invalid)).status, 400)
  }
  assert.deepEqual(await (await api('configuration')).json(), { dialogueLanguage: 'Español (México)' })
})
