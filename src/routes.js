// Derive a simple chain from explicit links, even if the file lists cards out of order.
export function linearPath({ entry, steps, transitions }) {
  if (transitions.length !== steps.length) return null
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
  return !nodes.size && id === (steps.length ? 'end' : null) ? path : null
}

export function displaySteps(graph) {
  return linearPath(graph)?.map(pair => pair.step) ?? graph.steps
}

function suggest({ steps, transitions }) {
  const titles = new Map()
  for (const step of steps) {
    titles.set(step.id, step.title)
    if (step.autoPrompt) step.prompt = step.title ? `Complete the ‘${step.title}’ step.` : ''
  }
  for (const exit of transitions) {
    // Drop old generated labels on edit. Keep any custom action name.
    if (exit.autoTitle) {
      delete exit.title
      delete exit.autoTitle
    }
    if (!exit.autoPrompt) continue
    const source = titles.get(exit.source)
    const target = titles.get(exit.target)
    const after = source ? `After ‘${source}’, if` : 'If'
    const action = exit.title ? `perform ‘${exit.title}’, then ` : ''
    const destination = exit.target === 'end' ? 'finish the workflow'
      : target ? `move to ‘${target}’` : 'move to the next step'
    exit.prompt = exit.condition
      ? `${after} ‘${exit.condition}’ is true, ${action}${destination}.` : ''
  }
}

export function editItem(graph, item, field, value) {
  if (field === 'prompt') delete item.autoPrompt
  item[field] = value
  suggest(graph)
}

export function addExit(graph, source) {
  const exit = { id: crypto.randomUUID(), source, target: 'end', condition: '', prompt: '', autoPrompt: true }
  graph.transitions.push(exit)
  return exit
}

export function removeExit(graph, id) {
  const exit = graph.transitions.find(edge => edge.id === id)
  if (exit && graph.transitions.some(edge => edge !== exit && edge.source === exit.source)) {
    graph.transitions.splice(graph.transitions.indexOf(exit), 1)
  }
}

export function appendStep(graph) {
  const chain = linearPath(graph)
  const id = crypto.randomUUID()
  if (!graph.steps.length) graph.entry = id
  if (chain?.length) chain.at(-1).transition.target = id
  graph.steps.push({ id, title: '', instance: 'primary', prompt: '', autoPrompt: true })
  addExit(graph, id)
  suggest(graph)
  return id
}

export function moveStep(graph, id, offset) {
  const chain = linearPath(graph)
  const order = chain ? chain.map(pair => pair.step) : graph.steps
  const from = order.findIndex(step => step.id === id)
  const to = from + offset
  if (from < 0 || !order[to]) return
  order.splice(to, 0, order.splice(from, 1)[0])
  graph.steps = order
  // Only a simple chain has an unambiguous successor for each position.
  if (chain) {
    graph.entry = order[0].id
    const exits = new Map(chain.map(pair => [pair.step.id, pair.transition]))
    graph.transitions = order.map((step, index) => {
      const exit = exits.get(step.id)
      exit.target = order[index + 1]?.id ?? 'end'
      return exit
    })
    suggest(graph)
  }
}

export function removeStep(graph, id) {
  const outgoing = graph.transitions.filter(exit => exit.source === id)
  const next = outgoing.length === 1 && outgoing[0].target !== id ? outgoing[0].target : ''
  graph.steps = graph.steps.filter(step => step.id !== id)
  graph.transitions = graph.transitions.filter(exit => exit.source !== id)
  for (const exit of graph.transitions) {
    if (exit.target === id) exit.target = next
  }
  if (graph.entry === id) {
    graph.entry = next && next !== 'end' ? next : graph.steps[0]?.id ?? null
  }
  suggest(graph)
}
