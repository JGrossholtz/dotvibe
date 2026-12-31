import { api, escape } from './ui.js'

export function mountNotifications(tab) {
  let loading, previous
  let byStep = new Map()
  tab.notificationsFor = id => {
    if (tab.dirty || tab.workflow.revision !== previous?.revision) return []
    return byStep.get(id) ?? []
  }
  tab.refreshNotifications = async () => {
    const { plugins, workflow } = tab
    const revision = workflow?.revision
    if (!revision || tab.dirty || tab.page !== 'workflow' || tab.view.hidden) return
    if (loading?.revision === revision && loading.plugins === plugins) return
    const request = loading = { plugins, revision }
    const sources = [{ path: 'notifications' }]
    for (const plugin of plugins ?? []) {
      if (plugin.enabled && plugin.notifications) {
        sources.push({ path: 'plugins/' + plugin.id + '/notifications', pluginId: plugin.id })
      }
    }
    const groups = await Promise.all(sources.map(async ({ path, pluginId }) => {
      try {
        const result = await api('projects/' + tab.id + '/' + path)
        if (result.revision === revision) return result.notifications.map(item => ({ ...item, pluginId }))
      } catch {
        // A failed request affects only its own zone until the next refresh.
      }
      return []
    }))
    if (loading !== request) return
    loading = null
    if (plugins !== tab.plugins || revision !== workflow.revision) return
    const signature = JSON.stringify(groups)
    if (previous?.revision === revision && previous.signature === signature) return
    previous = { revision, signature }
    byStep = new Map()
    for (const item of groups.flat()) {
      if (!byStep.has(item.stepId)) byStep.set(item.stepId, [])
      byStep.get(item.stepId).push(item)
    }
    tab.refreshDiagram()
  }
}

function notification(tab, stepId, item) {
  const button = document.createElement('button')
  button.className = 'step-notification'
  button.title = item.label
  button.setAttribute('aria-label', item.label)
  if (item.runId) button.onclick = () => tab.openRun(item.runId)
  else button.dataset.item = stepId
  if (item.textColor) button.style.color = item.textColor
  if (item.shape || item.icon) {
    const shape = item.shape ? `<path d="${escape(item.shape)}" fill="${escape(item.shapeColor ?? 'currentColor')}"/>` : ''
    const icon = item.icon ? `<path d="${escape(item.icon)}" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round"/>` : ''
    button.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">${shape}${icon}</svg>`
  }
  if (item.text) button.append(item.text)
  return button
}

export function notificationZones(tab, stepId, badges) {
  const items = tab.notificationsFor(stepId)
  if (!items.length && !badges.length) return []
  const zones = []
  function addZone(name, owned, pluginId) {
    if (!owned.length) return
    const zone = document.createElement('div')
    zone.className = 'notification-zone'
    if (pluginId) zone.dataset.plugin = pluginId
    zone.setAttribute('role', 'group')
    zone.setAttribute('aria-label', name + ' notifications')
    zone.append(...owned.map(item => notification(tab, stepId, item)))
    zones.push(zone)
  }
  addZone('dotvibe', items.filter(item => !item.pluginId))
  for (const plugin of tab.plugins ?? []) {
    if (!plugin.enabled) continue
    const owned = items.filter(item => item.pluginId === plugin.id)
    for (const badge of badges) {
      if (badge.pluginId === plugin.id) owned.push({ ...badge, label: plugin.name + ' · ' + badge.badge })
    }
    addZone(plugin.name, owned, plugin.id)
  }
  return zones
}
