import { escape, icon, pathIcon, stepMarker } from './ui.js'

export function marker(tab, id, size) {
  if (!tab.editor) return icon('plugin', size)
  return pathIcon(id === 'project' ? tab.editor.projectTab.icon : tab.editor.assignments.icon, size)
}

export function ownedBy(tab, instance) {
  return !!tab.editor && (!instance.plugin || instance.plugin === tab.editor.id)
}

export const tone = id => id === 'project' ? '' : 'delegate'

function selectedSession(tab, step) {
  return ownedBy(tab, tab.workflow.value.instances[step.instance]) ? step.instance : 'primary'
}

function owner(tab, id, instance) {
  return (ownedBy(tab, instance) && tab.profiles?.find(agent => agent.id === id)?.name) || tab.workflow.agentNames?.[id] ||
    (id === 'project' ? 'Supervisor' : id)
}

function assignmentColor(tab, session) {
  if (!ownedBy(tab, session)) return
  const { textColor, supervisorTextColor } = tab.editor.assignments
  return session.agent === 'project' ? supervisorTextColor ?? textColor : textColor
}

export function assignment(tab, step) {
  if (!tab.editor) return
  const { instances } = tab.workflow.value
  const session = instances[selectedSession(tab, step)]
  const text = owner(tab, session.agent, session) + ' / ' + (session.name ?? 'Main')
  const symbol = marker(tab, session.agent, 14)
  const badge = stepMarker('owner-mark ' + tone(session.agent), symbol, text, assignmentColor(tab, session))
  badge.title = text
  return badge
}

export function sessionField(tab, container, step) {
  const { instances } = tab.workflow.value
  container.innerHTML = ''
  if (!tab.editor) return
  const selected = selectedSession(tab, step)
  const current = instances[selected]
  const label = escape(tab.editor.assignments.label)
  const groups = new Map()
  for (const [id, session] of Object.entries(instances)) {
    if (!ownedBy(tab, session)) continue
    const name = owner(tab, session.agent, session)
    const options = groups.get(name) ?? []
    options.push(`<option value="${id}">${escape(session.name ?? 'Main')}</option>`)
    groups.set(name, options)
  }
  const agent = current.agent
  container.innerHTML = `<label>${label}<select aria-label="${label}">
    ${[...groups].map(([name, options]) =>
      `<optgroup label="${escape(name)}">${options.join('')}</optgroup>`).join('')}
    </select></label>
    <button type="button" class="edit-owner">
      ${marker(tab, agent, 14)}${escape(owner(tab, agent, current))} ${icon('right', 13)}</button>`
  const select = container.querySelector('select')
  select.value = selected
  select.onchange = () => {
    step.instance = select.value
    if (step.instance !== 'primary') instances[step.instance].plugin = tab.editor.id
    tab.changeSessions()
  }
  const edit = container.querySelector('button')
  if (edit) {
    edit.style.color = assignmentColor(tab, current) ?? ''
    edit.onclick = () => tab.showPage(tab.editorPage, agent)
    tab.renderOverrides(container, step, agent)
  }
}

export function mountSessions(tab, container, agent) {
  container.inert = tab.savingWorkflow
  const { instances, steps } = tab.workflow.value
  const labels = tab.editor.assignments
  const sessions = Object.entries(instances).filter(([, session]) => session.agent === agent.id && ownedBy(tab, session))
  const rows = sessions.map(([id, session]) => {
    const assigned = steps.filter(step => selectedSession(tab, step) === id)
    return `<div class="session-row">
      <label>${icon('transition', 16)}
        <input aria-label="Rename ${escape(session.name ?? 'Main')}" data-instance="${id}" value="${escape(session.name ?? 'Main')}">
      </label>
      <div>${assigned.map(step => `<span class="usage">${escape(step.title || 'Untitled step')}</span>`).join('') || '<small>Unused</small>'}</div>
    </div>`
  })
  container.innerHTML = `<div class="heading">
    <div><h2>${escape(labels.title)} <span class="owner-mark ${tone(agent.id)}">
      ${marker(tab, agent.id, 14)}<span data-owner>${escape(agent.name)}</span></span></h2>
      <p>${escape(labels.description)}</p></div>
    <button type="button">${icon('plus')}${escape(labels.newInstance)}</button></div>
    <form hidden><input aria-label="${escape(labels.instanceName)}" placeholder="${escape(labels.instanceName)}" required>
      <button type="submit">${escape(labels.add)}</button></form>
    <p class="error" role="alert"></p>
    ${rows.length ? '<div class="session-labels"><span>' + escape(labels.instanceName) + '</span><span>Assigned steps</span></div>' + rows.join('') : ''}`
  const form = container.querySelector('form')
  const field = form.querySelector('input')
  const error = container.querySelector('.error')
  container.querySelector('button').onclick = () => {
    form.hidden = false
    field.focus()
  }
  function valid(name, current) {
    const duplicate = sessions.some(([id, session]) => id !== current &&
      (session.name ?? 'Main').trim().toLowerCase() === name.trim().toLowerCase())
    error.textContent = !name.trim() ? 'Enter a name.' : duplicate ? 'This name is already in use.' : ''
    return !error.textContent
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (!valid(field.value)) return
    instances[crypto.randomUUID()] = { agent: agent.id, name: field.value.trim(), plugin: tab.editor.id }
    tab.changeSessions()
    mountSessions(tab, container, agent)
  }
  for (const input of container.querySelectorAll('[data-instance]')) {
    const id = input.dataset.instance
    // An invalid edit must never leave a hidden field blocking workflow saves.
    let original
    input.onfocus = () => { original = instances[id].name }
    input.oninput = () => {
      const accepted = valid(input.value, id)
      input.setAttribute('aria-invalid', !accepted)
      instances[id].name = accepted ? input.value : original
      tab.changeSessions()
    }
    input.onblur = () => {
      if (input.getAttribute('aria-invalid') !== 'true') return
      input.value = instances[id].name ?? 'Main'
      input.removeAttribute('aria-invalid')
      error.textContent = ''
    }
  }
}
