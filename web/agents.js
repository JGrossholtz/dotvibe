import { hasAgents, validKey } from './plugin-fields.js'
import { agentIcon, mountSessions, tone } from './assignments.js'
import { api, escape, icon, notify } from './ui.js'

function modelChoices(form, plugins, profile, changed) {
  const sources = plugins.filter(p => p.enabled && Object.keys(p.models).length)
  const model = form.elements.model
  const effort = form.elements.effort
  const warning = form.querySelector('.model-warning')
  const help = form.querySelector('.effort-help')
  const selected = sources.find(p => p.id === profile.provider)?.models[profile.model]
  const key = profile.model ? profile.provider + '/' + profile.model : ''
  const levels = selected?.reasoningEfforts ?? {}
  const missing = profile.effort && !Object.hasOwn(levels, profile.effort)
  const empty = '<option value="">Default</option>'
  model.innerHTML = empty + sources.map(provider =>
    `<optgroup label="${escape(provider.name)}">${Object.entries(provider.models).map(([id, choice]) =>
      `<option value="${provider.id}/${id}">${escape(provider.name)} / ${escape(choice.name)}</option>`
    ).join('')}</optgroup>`
  ).join('')
  if (key && !selected) model.add(new Option(key + ' (unavailable)', key))
  model.value = key
  model.disabled = !sources.length
  warning.textContent = !sources.length ? 'No provider enabled' : key && !selected ? 'Model unavailable' : ''
  effort.innerHTML = empty
  for (const [id, label] of Object.entries(levels)) effort.add(new Option(label, id))
  if (missing) effort.add(new Option(profile.effort + ' (unavailable)', profile.effort))
  effort.value = profile.effort ?? ''
  effort.disabled = !Object.keys(levels).length
  help.textContent = missing && selected ? 'Saved level unavailable.' : !sources.length ? ''
    : !key ? 'Choose a model first.' : selected && effort.disabled ? 'This model has fixed effort.' : ''
  model.onchange = () => {
    const [provider, id] = model.value.split('/')
    const next = sources.find(p => p.id === provider)?.models[id]
    const reset = profile.effort && !Object.hasOwn(next?.reasoningEfforts ?? {}, profile.effort)
    if (reset) profile.effort = ''
    profile.provider = provider
    profile.model = id
    modelChoices(form, plugins, profile, changed)
    if (reset) help.textContent = 'Reasoning effort reset to Default for this model.'
    changed()
  }
  effort.onchange = () => {
    profile.effort = effort.value
    changed()
  }
}

function newId(name, agents) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return validKey(slug) && !agents.some(a => a.id === slug) ? slug : 'agent-' + crypto.randomUUID()
}

export function mountAgents(tab, updateStart) {
  const view = tab.view.querySelector('.agents-page')
  const button = tab.view.querySelector('[data-page=agents]')
  const path = 'projects/' + tab.id + '/agents'
  const drafts = new Map()
  let selected = 'project'
  let request = 0

  function sidebar() {
    const panel = view.querySelector('.side-panel')
    const { instances } = tab.workflow.value
    panel.innerHTML = `<h2>Project agents</h2>${tab.agents.map(agent => {
      const count = Object.values(instances).filter(session => session.agent === agent.id).length
      const role = agent.id === 'project' ? 'Supervisor' : count + (count === 1 ? ' session' : ' sessions')
      return `<button class="agent-item ${tone(agent.id)}" data-owner-id="${agent.id}" aria-pressed="${agent.id === selected}">
        <span class="avatar">${icon(agentIcon(agent.id), 18)}</span>
        <span><strong>${escape(agent.name)}${drafts.has(agent.id) ? ' *' : ''}</strong><small>${role}</small></span>
      </button>`
    }).join('')}
    <button class="new-agent">${icon('plus')}New agent${drafts.has('') ? ' *' : ''}</button>`
    for (const row of panel.querySelectorAll('button')) row.onclick = () => render(row.dataset.ownerId ?? '')
  }

  function render(id = selected) {
    selected = id
    if (!tab.workflow || !tab.agents) return
    const saved = tab.agents.find(agent => agent.id === id)
    const profile = drafts.get(id) ?? { ...(saved ?? { id, name: '', instructions: '', revision: null }) }
    const label = profile.name || 'New agent'
    view.innerHTML = `<div class="project-sheet">
      <div class="side-panel"></div>
      <div class="detail-panel ${tone(id)}">
        <form class="profile-form">
          <div class="heading">
            <div class="profile-title"><span class="avatar">${icon(agentIcon(id), 20)}</span>
              <h1 data-owner>${escape(label)}</h1>${id === 'project' ? '<span class="owner-mark">Supervisor</span>' : ''}</div>
            <div class="actions">
              <button type="button" class="discard" ${drafts.has(id) ? '' : 'hidden'}>Discard</button>
              <button class="primary" type="submit">${icon('save')}Save agent</button>
            </div>
          </div>
          <div class="profile-fields">
            <label>Name<input name="displayName" aria-label="Name" value="${escape(profile.name)}" required></label>
            <label><span>Model <span class="model-warning"></span></span><select name="model" aria-label="Model"></select></label>
            <label>Reasoning effort<select name="effort" aria-label="Reasoning effort"></select>
              <small class="effort-help" role="status"></small></label>
          </div>
          <label><span class="heading">Instructions<code></code></span>
            <textarea name="instructions" rows="5" aria-label="Instructions" required></textarea></label>
          <p class="error" role="alert"></p>
        </form>
        <div class="sessions"></div>
      </div>
    </div>`
    sidebar()
    const form = view.querySelector('.profile-form')
    const discard = form.querySelector('.discard')
    const name = form.elements.displayName
    const text = form.elements.instructions
    text.value = profile.instructions
    const file = form.querySelector('code')
    const display = () => {
      for (const owner of view.querySelectorAll('[data-owner]')) owner.textContent = name.value || 'New agent'
      file.textContent = '.vibe/agents/' + (id || profile.newId || '<agent-id>') + '/AGENT.md'
    }
    function changed() {
      if (!drafts.has(id)) {
        drafts.set(id, profile)
        discard.hidden = false
        tab.agentDirty = true
        sidebar()
        updateStart()
      }
    }
    name.oninput = () => {
      profile.name = name.value
      if (!id) profile.newId = newId(profile.name, tab.agents)
      display()
      changed()
    }
    text.oninput = () => {
      profile.instructions = text.value
      changed()
    }
    function reset() {
      drafts.delete(id)
      tab.agentDirty = !!drafts.size
      updateStart()
    }
    discard.onclick = () => {
      reset()
      render(id || 'project')
    }
    modelChoices(form, tab.plugins, profile, changed)
    const sessions = view.querySelector('.sessions')
    if (saved) mountSessions(tab, sessions, profile)
    else sessions.innerHTML = '<p>Save the agent to add sessions.</p>'
    display()
    form.onsubmit = async event => {
      event.preventDefault()
      view.inert = true
      try {
        const result = await api(path + '/' + (id || profile.newId), profile)
        if (saved) tab.agents[tab.agents.indexOf(saved)] = result
        else tab.agents.push(result)
        if (id === 'project') tab.agent = { value: result.instructions, revision: result.fileRevision }
        reset()
        render(result.id)
        tab.refreshAssignments?.()
        notify(result.warning ? 'Agent saved. ' + result.warning : 'Agent saved', !!result.warning)
      } catch (error) {
        form.querySelector('.error').textContent = error.message
      } finally {
        view.inert = false
      }
    }
  }

  tab.renderAgents = render
  tab.updateSessionList = sidebar
  tab.refreshAgents = async () => {
    const current = ++request
    tab.multi = tab.plugins.some(hasAgents)
    button.hidden = !tab.multi
    tab.view.querySelector('.agent').hidden = tab.multi || tab.page !== 'workflow'
    if (!tab.multi) {
      if (tab.page === 'agents') tab.showPage('workflow')
      tab.refreshAssignments?.()
      return
    }
    try {
      const agents = await api(path)
      if (request !== current) return
      tab.agents = agents
      const supervisor = agents.find(agent => agent.id === 'project')
      tab.agent = { value: supervisor.instructions, revision: supervisor.fileRevision }
      if (tab.page === 'agents') render()
      tab.refreshAssignments?.()
      updateStart()
    } catch (error) {
      if (request === current) view.innerHTML = `<p class="error">${escape(error.message)}</p>`
    }
  }
}
