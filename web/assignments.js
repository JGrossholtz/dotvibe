import { escape, icon, pathIcon, stepMarker } from './ui.js'

export function marker(tab, id, size) {
  if (!tab.editor) return icon('plugin', size)
  return pathIcon(id === 'project' ? tab.editor.projectTab.icon : tab.editor.assignments.icon, size)
}

export function ownedBy(tab, instance) {
  return !!tab.editor && (!instance.plugin || instance.plugin === tab.editor.id)
}

export const tone = id => id === 'project' ? '' : 'delegate'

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
  if (!tab.editor && step.instance === 'primary') return
  const session = tab.workflow.value.instances[step.instance]
  const text = owner(tab, session.agent, session) + ' / ' + (session.name ?? 'Main')
  const symbol = ownedBy(tab, session) ? marker(tab, session.agent, 14) : icon('plugin', 14)
  const badge = stepMarker('owner-mark ' + tone(session.agent), symbol, text, assignmentColor(tab, session))
  badge.title = text
  return badge
}

export function sessionField(tab, container, step) {
  const { instances } = tab.workflow.value
  container.innerHTML = ''
  if (!tab.editor && step.instance === 'primary') return
  const current = instances[step.instance]
  const editable = ownedBy(tab, current)
  const label = editable ? escape(tab.editor.assignments.label) : 'Agent session'
  const groups = new Map()
  for (const [id, session] of Object.entries(instances)) {
    if ((!editable || !ownedBy(tab, session)) && !['primary', step.instance].includes(id)) continue
    const name = owner(tab, session.agent, session)
    const options = groups.get(name) ?? []
    options.push(`<option value="${id}">${escape(session.name ?? 'Main')}</option>`)
    groups.set(name, options)
  }
  const agent = instances[step.instance].agent
  container.innerHTML = `<label>${label}<select aria-label="${label}">
    ${[...groups].map(([name, options]) =>
      `<optgroup label="${escape(name)}">${options.join('')}</optgroup>`).join('')}
    </select></label>
    ${editable ? `<button type="button" class="edit-owner">
      ${marker(tab, agent, 14)}${escape(owner(tab, agent, current))} ${icon('right', 13)}</button>` : ''}`
  const select = container.querySelector('select')
  select.value = step.instance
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
  const all = Object.entries(instances).filter(([, session]) => session.agent === agent.id)
  const sessions = all.filter(([, session]) => ownedBy(tab, session))
  const rows = sessions.map(([id, session]) => {
    const assigned = steps.filter(step => step.instance === id)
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
    const duplicate = all.find(([id, session]) => id !== current &&
      (session.name ?? 'Main').trim().toLowerCase() === name.trim().toLowerCase())
    const owner = duplicate?.[1].plugin
    error.textContent = !name.trim() ? 'Enter a name.' : !duplicate ? ''
      : owner && owner !== tab.editor.id ? 'This name is already in use by ' + owner + '.'
        : 'This name is already in use.'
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
    input.oninput = () => {
      instances[id].name = input.value
      input.setAttribute('aria-invalid', !valid(input.value, id))
      tab.changeSessions()
    }
  }
}
