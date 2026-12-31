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
    if (!plugins || !revision || tab.dirty || tab.page !== 'workflow' || tab.view.hidden) return
    if (loading?.plugins === plugins && loading.revision === revision) return
    const request = loading = { plugins, revision }
    const sources = plugins.filter(plugin => plugin.enabled && plugin.notifications)
    const groups = await Promise.all(sources.map(async plugin => {
      try {
        const result = await api('projects/' + tab.id + '/plugins/' + plugin.id + '/notifications')
        if (result.revision === revision) return result.notifications.map(item => ({ ...item, pluginId: plugin.id }))
      } catch {
        // A failed plugin loses only its own notifications until the next refresh.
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
  for (const plugin of tab.plugins) {
    if (!plugin.enabled) continue
    const owned = items.filter(item => item.pluginId === plugin.id)
    for (const badge of badges) {
      if (badge.pluginId === plugin.id) owned.push({ ...badge, label: plugin.name + ' · ' + badge.badge })
    }
    if (!owned.length) continue
    const zone = document.createElement('div')
    zone.className = 'notification-zone'
    zone.dataset.plugin = plugin.id
    zone.setAttribute('role', 'group')
    zone.setAttribute('aria-label', plugin.name + ' notifications')
    zone.append(...owned.map(item => notification(tab, stepId, item)))
    zones.push(zone)
  }
  return zones
}
