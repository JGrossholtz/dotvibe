import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyGraph } from '../src/graph.js'
import { appendStep, linearPath, moveStep, removeStep } from '../src/linear.js'

test('path edits reconnect stable IDs and retain the outgoing transition of each step', () => {
  const graph = emptyGraph()
  const a = appendStep(graph)
  const b = appendStep(graph)
  const c = appendStep(graph)
  const [first, second, third] = linearPath(graph)
  assert.equal(graph.entry, a)
  second.transition.title = 'Submit'
  second.transition.condition = 'Ready'
  moveStep(graph, b, -1)
  assert.equal(graph.entry, b)
  assert.deepEqual(linearPath(graph), [second, first, third])
  assert.equal(second.transition.target, a)
  assert.equal(second.transition.condition, 'Ready')
  assert.equal(first.transition.target, c)
  removeStep(graph, a)
  assert.equal(second.transition.target, c)
  removeStep(graph, c)
  assert.equal(second.transition.target, 'end')
  assert.equal(second.transition.title, 'Submit')
  removeStep(graph, b)
  assert.deepEqual(graph, emptyGraph())
})
