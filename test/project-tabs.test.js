import test from 'node:test'
import assert from 'node:assert/strict'
import { parseManifest } from '../src/plugin-sources.js'

test('project tabs require a title, a renderer and bounded SVG path data', () => {
  const parse = (projectTab, view = 'Library') =>
    parseManifest(JSON.stringify({ name: 'Docs', version: '1', view, projectTab }), 'docs')
  const tab = { title: 'Documents', icon: 'M4 5L12 20L20 5Z' }
  assert.deepEqual(parse(tab).projectTab, tab)
  for (const icon of ['<svg>', '" onload="bad()', 10, 'M1 1' + 'L1 2'.repeat(1000)]) {
    assert.throws(() => parse({ ...tab, icon }), /manifest/)
  }
  assert.throws(() => parse({ ...tab, title: ' ' }), /manifest/)
  assert.throws(() => parse(tab, ''), /manifest/)
})
