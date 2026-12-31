function editor({ providers }) {
  const models = []
  const efforts = {}
  for (const source of providers) {
    for (const [id, model] of Object.entries(source.models)) {
      const value = source.id + '/' + id
      models.push({ value, group: source.name, label: source.name + ' / ' + model.name })
      efforts[value] = Object.entries(model.reasoningEfforts).map(([value, label]) => ({ value, label }))
    }
  }
  return { fields: [
    {
      key: 'model', groupKey: 'provider', label: 'Model', options: models,
      empty: 'No provider enabled', unavailable: 'Model unavailable'
    },
    {
      key: 'effort', dependsOn: 'model', label: 'Reasoning effort', options: efforts, stepOverride: true,
      waiting: 'Choose a model first.', fixed: 'This model has fixed effort.',
      unavailable: 'Saved level unavailable.', reset: 'Reasoning effort reset to Default for this model.'
    }
  ] }
}

function preferences({ provider, model, effort }) {
  if (!provider && !model && !effort) return {}
  if (!provider || !model) throw new Error('Choose a valid model and reasoning effort.')
  return { provider, model, ...(effort ? { effort } : {}) }
}

function profile({ id, name, profiles, values, providers }) {
  for (const [other, item] of Object.entries(profiles)) {
    if (other !== id && item.name.trim().toLowerCase() === name.toLowerCase()) {
      throw new Error('Agent names must be unique.')
    }
  }
  const metadata = preferences(values)
  const previous = profiles[id] ?? {}
  if (metadata.model && ['provider', 'model', 'effort'].some(key => metadata[key] !== previous[key])) {
    const source = providers.find(p => p.id === metadata.provider)
    const model = source && Object.hasOwn(source.models, metadata.model) && source.models[metadata.model]
    if (!model || (metadata.effort && !Object.hasOwn(model.reasoningEfforts, metadata.effort))) {
      throw new Error('This model or reasoning effort is unavailable.')
    }
  }
  return { metadata }
}

function assignments({ args, assignments }) {
  const index = new Map(assignments.map(item => [item.stepId, item]))
  const selected = args.length ? args.map(id => {
    if (!index.has(id)) throw new Error('Unknown step ' + id + '.')
    return index.get(id)
  }) : assignments
  const rows = selected.map(({ stepId, instanceId, agent, name, fields }) => ({
    stepId, instanceId, agent, session: name ?? 'Main', effortOverride: fields.effort
  }))
  return { text: JSON.stringify(rows, null, 2) }
}

module.exports = request => {
  if (request.type === 'currentStep') return { sessionCommand: true }
  if (request.type === 'stepHistory') {
    return { items: request.steps.map(({ visit }) => ({ visit, sessionCommand: true })) }
  }
  if (request.type === 'command' && request.name === 'assignments') return assignments(request)
  if (request.type === 'editor') return editor(request)
  if (request.type === 'profile') return profile(request)
  if (request.type === 'resolve') return { action: request.bound ? 'resume' : 'create' }
  if (request.type !== 'context' || !request.steps.some(step => step.instance !== 'primary')) return {}
  return {
    text: `Before each step, run dotvibe run resolve RUN STEP with the run and step IDs.
Only primary directs the workflow. For self, perform the step yourself.
For create, start a native subagent and immediately run dotvibe run bind RUN INSTANCE PROVIDER SESSION with the returned instanceId and the tool's exact session ID.
For resume, reuse that provider and providerSessionId. Never silently replace a conversation.
Give each subagent its frozen instructions, shared working folder, assigned step, acceptance criteria and relevant evidence or feedback only. Even a second supervisor session must return its result to you without choosing an exit.
Wait for the result. If you cannot create, bind or resume a session, pause before any exit. Report the step, session and reason and ask how to proceed.`
  }
}
