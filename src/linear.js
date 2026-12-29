// Follow IDs, never array order. Consume each source once to detect cycles.
export function linearPath({ entry, instances, steps, transitions }) {
  if (Object.keys(instances).length !== 1 || instances.primary?.agent !== 'project') {
    throw new Error('This editor supports only the project supervisor.')
  }
  const nodes = new Map(steps.map(step => [step.id, step]))
  const edges = new Map(transitions.map(edge => [edge.source, edge]))
  const path = []
  let id = entry
  while (nodes.has(id) && edges.has(id)) {
    const transition = edges.get(id)
    path.push({ step: nodes.get(id), transition })
    nodes.delete(id)
    id = transition.target
  }
  if (path.length !== steps.length || path.length !== transitions.length ||
      id !== (steps.length ? 'end' : null)) {
    throw new Error('This editor supports only linear workflows. Your file was left unchanged.')
  }
  return path
}

function reconnect(graph, path) {
  graph.entry = path[0]?.step.id ?? null
  graph.steps = path.map(pair => pair.step)
  graph.transitions = path.map(({ transition }, index) => {
    transition.target = path[index + 1]?.step.id ?? 'end'
    return transition
  })
}

export function appendStep(graph) {
  const path = linearPath(graph)
  const id = crypto.randomUUID()
  path.push({
    step: { id, title: '', instance: 'primary', prompt: '' },
    transition: { id: crypto.randomUUID(), source: id, title: '', condition: '', prompt: '' }
  })
  reconnect(graph, path)
  return id
}

export function moveStep(graph, id, offset) {
  const path = linearPath(graph)
  const from = path.findIndex(pair => pair.step.id === id)
  const to = from + offset
  if (from < 0 || !path[to]) return
  const [pair] = path.splice(from, 1)
  path.splice(to, 0, pair)
  reconnect(graph, path)
}

export function removeStep(graph, id) {
  reconnect(graph, linearPath(graph).filter(pair => pair.step.id !== id))
}
