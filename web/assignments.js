import { escape, icon } from './ui.js'

export const agentIcon = id => id === 'project' ? 'agent' : 'code'
export const tone = id => id === 'project' ? '' : 'delegate'

function owner(tab, id) {
  return tab.agents?.find(agent => agent.id === id)?.name || tab.workflow.agentNames?.[id] ||
    (id === 'project' ? 'Supervisor' : id)
}

export function assignment(tab, step) {
  if (!tab.multi && step.instance === 'primary') return ''
  const session = tab.workflow.value.instances[step.instance]
  const text = escape(owner(tab, session.agent) + ' / ' + (session.name ?? 'Main'))
  return `<span class="owner-mark ${tone(session.agent)}" title="${text}">
    ${icon(agentIcon(session.agent), 14)}<span>${text}</span></span>`
}

export function sessionField(tab, container, step) {
  const { instances } = tab.workflow.value
  container.innerHTML = ''
  if (!tab.multi && step.instance === 'primary') return
  const groups = new Map()
  for (const [id, session] of Object.entries(instances)) {
    if (!tab.multi && !['primary', step.instance].includes(id)) continue
    const options = groups.get(session.agent) ?? []
    options.push(`<option value="${id}">${escape(session.name ?? 'Main')}</option>`)
    groups.set(session.agent, options)
  }
  const agent = instances[step.instance].agent
  container.innerHTML = `<label>Session<select aria-label="Session">
    ${[...groups].map(([id, options]) =>
      `<optgroup label="${escape(owner(tab, id))}">${options.join('')}</optgroup>`).join('')}
    </select></label>
    ${tab.multi ? `<button type="button" class="edit-owner">
      ${icon(agentIcon(agent), 14)}${escape(owner(tab, agent))} ${icon('right', 13)}</button>` : ''}`
  const select = container.querySelector('select')
  select.value = step.instance
  select.onchange = () => {
    step.instance = select.value
    tab.changeSessions()
  }
  const edit = container.querySelector('button')
  if (edit) edit.onclick = () => tab.showPage(tab.editorPage, agent)
}

export function mountSessions(tab, container, agent) {
  const { instances, steps } = tab.workflow.value
  const sessions = Object.entries(instances).filter(([, session]) => session.agent === agent.id)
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
    <div><h2>Sessions <span class="owner-mark ${tone(agent.id)}">
      ${icon(agentIcon(agent.id), 14)}<span data-owner>${escape(agent.name)}</span></span></h2>
      <p>Each session keeps its own conversation.</p></div>
    <button type="button">${icon('plus')}New session</button></div>
    <form hidden><input aria-label="Session name" placeholder="Session name" required>
      <button type="submit">Add session</button></form>
    <p class="error" role="alert"></p>
    ${rows.length ? '<div class="session-labels"><span>Session name</span><span>Assigned steps</span></div>' + rows.join('') : ''}`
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
    error.textContent = !name.trim() ? 'Enter a session name.' : duplicate ? 'This agent already has that session.' : ''
    return !error.textContent
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (!valid(field.value)) return
    instances[crypto.randomUUID()] = { agent: agent.id, name: field.value.trim() }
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
