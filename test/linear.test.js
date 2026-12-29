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
  editItem(linearPath(graph), second.transition, 'title', 'Submit')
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

test('suggestions update on moves without changing user titles or instructions', () => {
  const graph = emptyGraph()
  const a = appendStep(graph)
  appendStep(graph)
  const [first, second] = linearPath(graph)
  assert.equal(first.transition.title, 'Continue')
  assert.equal(second.transition.title, 'Finish')
  first.step.title = 'First'
  second.step.title = 'Second'
  second.transition.title = 'Review'
  delete second.transition.autoTitle
  first.transition.prompt = 'Custom'
  delete first.transition.autoPrompt
  moveStep(graph, a, 1)
  assert.equal(first.transition.title, 'Finish')
  assert.equal(first.transition.prompt, 'Custom')
  assert.equal(second.transition.title, 'Review')
  assert.equal(second.transition.prompt, 'After ‘Second’, perform ‘Review’ before moving to ‘First’.')
})
