import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyGraph } from '../src/graph.js'
import { appendStep, editItem, linearPath, moveStep, removeStep } from '../src/linear.js'

test('path edits reconnect stable IDs and retain the outgoing transition of each step', () => {
  const graph = emptyGraph()
  const a = appendStep(graph)
  const b = appendStep(graph)
  const c = appendStep(graph)
  const [first, second, third] = linearPath(graph)
  assert.equal(graph.entry, a)
  editItem(linearPath(graph), second.transition, 'condition', 'Ready')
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
  assert.equal(second.transition.condition, 'Ready')
  removeStep(graph, b)
  assert.deepEqual(graph, emptyGraph())
})

test('only the transition prompt depends on its condition and destination', () => {
  const graph = emptyGraph()
  const a = appendStep(graph)
  appendStep(graph)
  const [first, second] = linearPath(graph)
  const path = [first, second]
  editItem(path, first.step, 'title', 'First')
  editItem(path, second.step, 'title', 'Second')
  editItem(path, first.transition, 'condition', 'Submitted')
  editItem(path, second.transition, 'condition', 'Approved')
  assert.equal(first.step.prompt, 'Complete the ‘First’ step.')
  assert.equal(first.transition.prompt, 'After ‘First’, if ‘Submitted’ is true, move to ‘Second’.')
  editItem(path, first.transition, 'prompt', 'Custom')
  moveStep(graph, a, 1)
  assert.equal(first.transition.condition, 'Submitted')
  assert.equal(first.transition.prompt, 'Custom')
  assert.equal(second.transition.condition, 'Approved')
  assert.equal(second.transition.prompt, 'After ‘Second’, if ‘Approved’ is true, move to ‘First’.')
})
