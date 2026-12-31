export function validKey(key) {
  return typeof key === 'string' && /^[a-z][a-z0-9-]{0,62}$/.test(key) && key !== 'constructor'
}

export function textFields(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, text]) => validKey(key) && typeof text === 'string')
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

// The editor checks its draft and the daemon checks the last saved steps.
export function requirements({ steps, instances }, plugins) {
  const ids = new Set(steps.flatMap(step => Object.keys(step.plugins ?? {})))
  const owners = new Set(steps.filter(step => step.instance !== 'primary')
    .map(step => assignmentOwner(instances[step.instance], plugins)))
  for (const id of owners) ids.add(id)
  const missing = []
  for (const id of ids) {
    const info = plugins.find(plugin => plugin.id === id)
    if (info?.enabled && (!owners.has(id) || info.assignments)) continue
    if (owners.has(id) && info?.installed && !info.error && !info.assignments) {
      missing.push({ id, name: info.name, status: 'missing assignment support in this version', available: false,
        hint: 'Install a compatible version in Home or reassign the affected steps.' })
      continue
    }
    const status = !info || info.error ? 'unavailable' : info.installed ? 'disabled' : 'not installed'
    missing.push({ id, name: info?.name ?? id ?? 'Assignment plugin', status, available: status !== 'unavailable' })
  }
  return missing
}
