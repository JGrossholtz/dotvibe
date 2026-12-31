import { textFields, validKey } from './plugin-fields.js'

export function emptyGraph() {
  return {
    version: 1,
    entry: null,
    instances: { primary: { agent: 'project' } },
    steps: [],
    transitions: []
  }
}

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function identifier(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]+$/.test(value)
}

// Branches and cycles are valid in storage. The editor limits are separate.
export function validateGraph(graph) {
  if (graph?.version !== 1 || !Array.isArray(graph.steps) || !Array.isArray(graph.transitions)) {
    throw new Error('Unsupported workflow format.')
  }
  const { entry, instances, steps, transitions } = graph
  if (!instances || Array.isArray(instances) || typeof instances !== 'object') {
    throw new Error('Invalid agent instances.')
  }
  for (const [key, instance] of Object.entries(instances)) {
    if (!identifier(key) || !identifier(instance?.agent)) throw new Error('Invalid agent instance.')
    if (instance.plugin !== undefined && (!validKey(instance.plugin) || key === 'primary')) {
      throw new Error('Invalid assignment plugin.')
    }
  }

  const ids = new Set(['end'])
  for (const item of [...steps, ...transitions]) {
    if (!identifier(item?.id) || ids.has(item.id)) throw new Error('Missing, duplicate or reserved ID.')
    ids.add(item.id)
    if (!nonempty(item.prompt)) throw new Error('Each item needs text.')
    if (item.autoPrompt !== undefined && typeof item.autoPrompt !== 'boolean') {
      throw new Error('Invalid automatic text flag.')
    }
  }

  const outgoing = new Map()
  for (const step of steps) {
    if (!nonempty(step.title)) throw new Error('Each step needs a title.')
    if (!identifier(step.instance) || !Object.hasOwn(instances, step.instance)) {
      throw new Error('Unknown agent instance for step “' + step.title + '”.')
    }
    if (step.plugins !== undefined) {
      if (!step.plugins || typeof step.plugins !== 'object' || Array.isArray(step.plugins) ||
          Object.entries(step.plugins).some(([id, fields]) => !validKey(id) || !textFields(fields))) {
        throw new Error('Invalid plugin properties on step “' + step.title + '”.')
      }
    }
    outgoing.set(step.id, [])
  }
  if (steps.length ? !outgoing.has(entry) : entry !== null) throw new Error('Invalid entry step.')
  for (const { source, target, condition, title, autoTitle } of transitions) {
    if (title !== undefined && !nonempty(title)) throw new Error('Invalid transition title.')
    if (autoTitle !== undefined && typeof autoTitle !== 'boolean') throw new Error('Invalid automatic title flag.')
    if (!outgoing.has(source) || (target !== 'end' && !outgoing.has(target))) {
      throw new Error('Unknown transition endpoint.')
    }
    if (!nonempty(condition)) throw new Error('Each transition needs an exit condition.')
    outgoing.get(source).push(target)
  }

  const pending = steps.length ? [entry] : []
  const seen = new Set()
  while (pending.length) {
    const id = pending.pop()
    if (id === 'end' || seen.has(id)) continue
    seen.add(id)
    const targets = outgoing.get(id)
    if (!targets.length) throw new Error('Each step needs an outgoing transition.')
    pending.push(...targets)
  }
  const missing = steps.find(step => !seen.has(step.id))
  if (missing) throw new Error(`Step “${missing.title}” is unreachable. Connect it from another step.`)
}
