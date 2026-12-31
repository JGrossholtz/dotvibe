export function validKey(key) {
  return typeof key === 'string' && /^[a-z][a-z0-9-]{0,62}$/.test(key) && key !== 'constructor'
}

export function textFields(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, text]) => validKey(key) && typeof text === 'string')
}

export function hasAgents(plugin) {
  return plugin?.id === 'multi-agent' && plugin.enabled && plugin.source === 'Bundled' && plugin.agentSessions
}

// The editor checks its draft and the daemon checks the last saved steps.
export function requirements(steps, plugins) {
  const ids = new Set(steps.flatMap(step => Object.keys(step.plugins ?? {})))
  const delegated = steps.some(step => step.instance && step.instance !== 'primary')
  if (delegated) ids.add('multi-agent')
  const missing = []
  for (const id of ids) {
    const info = plugins.find(plugin => plugin.id === id)
    if (info?.enabled && (id !== 'multi-agent' || !delegated || hasAgents(info))) continue
    const status = !info || info.error ? 'unavailable' : info.installed ? 'disabled' : 'not installed'
    missing.push({ id, name: info?.name ?? id, status, available: status !== 'unavailable' })
  }
  return missing
}
