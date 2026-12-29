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
