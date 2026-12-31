export function validKey(key) {
  return typeof key === 'string' && /^[a-z][a-z0-9-]{0,62}$/.test(key) && key !== 'constructor'
}

export function textFields(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, text]) => validKey(key) && typeof text === 'string')
}

// Compare the active packages shown by the browser with those used for Start.
export function activePackages(plugins) {
  return plugins.filter(plugin => plugin.enabled).map(({ id, source, manifestRevision }) => [id, source, manifestRevision])
}

// Shared by the draft preview and the daemon. A value is always literal text.
export function stepContributions(step, plugins) {
  const items = []
  for (const plugin of plugins) {
    const fields = step.plugins?.[plugin.id]
    if (!plugin.enabled || !fields) continue
    for (const [key, contribution] of Object.entries(plugin.stepContributions ?? {})) {
      const value = fields[key]
      if (!value?.trim()) continue
      const expand = text => text?.replace('{value}', () => value)
      items.push({
        pluginId: plugin.id, name: plugin.name, icon: contribution.icon,
        textColor: contribution.textColor, placement: contribution.placement,
        badge: expand(contribution.badge), prompt: expand(contribution.prompt)
      })
    }
  }
  return items
}

// Older workflows did not record an owner. Infer one only when unambiguous.
export function assignmentOwner(instance, plugins) {
  if (instance.plugin) return instance.plugin
  const choices = plugins.filter(plugin => plugin.assignments)
  const active = choices.find(plugin => plugin.enabled)
  return active?.id ?? (choices.length === 1 ? choices[0].id : undefined)
}

// Describe only the data that the next workflow save would remove.
export function inactiveContributions({ steps, instances }, plugins) {
  const catalog = new Map(plugins.map(plugin => [plugin.id, plugin]))
  const editor = plugins.find(plugin => plugin.enabled && plugin.assignments)
  const inactive = new Map()
  function contribution(id) {
    if (!inactive.has(id)) inactive.set(id, { id, fields: [], sessions: [], fallbackSteps: [] })
    return inactive.get(id)
  }
  for (const [key, session] of Object.entries(instances)) {
    if (key === 'primary' || (editor && (!session.plugin || session.plugin === editor.id))) continue
    contribution(assignmentOwner(session, plugins)).sessions.push(key)
  }
  for (const step of steps) {
    for (const id of Object.keys(step.plugins ?? {})) {
      if (!catalog.get(id)?.enabled) contribution(id).fields.push(step.id)
    }
    if (step.instance === 'primary') continue
    const owner = assignmentOwner(instances[step.instance], plugins)
    if (!editor || owner !== editor.id) contribution(owner).fallbackSteps.push(step.id)
  }
  return [...inactive.values()].map(item => {
    const info = catalog.get(item.id)
    const name = info?.name ?? item.id ?? 'Assignment editor'
    if (item.sessions.length && info?.installed && !info.error && !info.assignments) {
      return { ...item, name, status: 'missing assignment support in this version', available: false,
        hint: 'Install a compatible version in Home to restore these sessions.' }
    }
    const status = !info || info.error ? 'unavailable' : info.installed ? 'disabled' : 'not installed'
    return { ...item, name, status, available: status !== 'unavailable' }
  })
}

// Compare the removals shown by the browser with those planned by the daemon.
export function cleanupPlan(inactive) {
  return inactive.map(({ id, fields, sessions }) => [id, fields, sessions])
}

// Keep the editor's draft intact until the daemon confirms an explicit save.
export function withoutUnavailable(graph, inactive) {
  if (!inactive.length) return graph
  const result = structuredClone(graph)
  const steps = new Map(result.steps.map(step => [step.id, step]))
  for (const { id, fields, sessions, fallbackSteps } of inactive) {
    for (const key of sessions) delete result.instances[key]
    for (const key of fallbackSteps) steps.get(key).instance = 'primary'
    for (const key of fields) {
      const step = steps.get(key)
      delete step.plugins[id]
      if (!Object.keys(step.plugins).length) delete step.plugins
    }
  }
  return result
}
