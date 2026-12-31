import { validKey } from './plugin-fields.js'
import { marker, mountSessions, ownedBy, tone } from './assignments.js'
import { api, escape, icon, notify } from './ui.js'

function choices(form, fields, values, changed) {
  const panel = form.querySelector('.profile-fields')
  const value = field => field.groupKey && values[field.key]
    ? values[field.groupKey] + '/' + values[field.key] : values[field.key] || ''
  const controls = new Map()
  for (const field of fields) {
    const label = document.createElement('label')
    label.innerHTML = `<span>${escape(field.label)} <span class="choice-warning"></span></span>
      <select aria-label="${escape(field.label)}"></select><small class="choice-help" role="status"></small>`
    panel.append(label)
    const select = label.querySelector('select')
    controls.set(field.key, { field, select })
    select.onchange = () => {
      if (field.groupKey) {
        const [group, item] = select.value.split('/')
        values[field.groupKey] = group
        values[field.key] = item || ''
      } else values[field.key] = select.value
      refresh(field.key)
      changed()
    }
  }

  function refresh(changedKey) {
    for (const { field, select } of controls.values()) {
      const parent = controls.get(field.dependsOn)
      const key = parent && value(parent.field)
      const items = parent ? (Object.hasOwn(field.options, key) ? field.options[key] : []) : field.options
      const available = items.some(item => item.value === value(field))
      const reset = value(field) && !available && parent && field.dependsOn === changedKey
      if (reset) values[field.key] = ''
      const current = value(field)
      select.replaceChildren(new Option('Default', ''))
      const groups = new Map()
      for (const option of items) {
        if (option.group && !groups.has(option.group)) {
          const group = document.createElement('optgroup')
          group.label = option.group
          groups.set(option.group, group)
          select.append(group)
        }
        const target = groups.get(option.group) ?? select
        target.append(new Option(option.label, option.value))
      }
      if (current && !available) select.add(new Option(current + ' (unavailable)', current))
      select.value = current
      select.disabled = !items.length
      const unavailable = current && !available ? field.unavailable : ''
      select.parentElement.querySelector('.choice-warning').textContent = parent ? ''
        : !items.length ? field.empty ?? '' : unavailable ?? ''
      select.parentElement.querySelector('.choice-help').textContent = !parent || parent.select.disabled ? ''
        : reset ? field.reset : unavailable || (!key ? field.waiting : !items.length ? field.fixed : '')
    }
  }
  refresh()
}

function newId(name, agents) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return validKey(slug) && !agents.some(a => a.id === slug) ? slug : 'agent-' + crypto.randomUUID()
}

export function mountProfiles(tab, updateStart) {
  const view = tab.view.querySelector('.profiles-page')
  const byPlugin = new Map()
  let drafts, fields, labels, path
  let selected = 'project'
  let request = 0

  function sidebar() {
    const panel = view.querySelector('.side-panel')
    const { instances } = tab.workflow.value
    panel.innerHTML = `<h2>${escape(labels.heading)}</h2>${tab.profiles.map(agent => {
      const count = Object.values(instances).filter(item => item.agent === agent.id && ownedBy(tab, item)).length
      const unit = count === 1 ? labels.label : labels.title
      const role = agent.id === 'project' ? 'Supervisor' : count + ' ' + escape(unit.toLowerCase())
      return `<button class="profile-item ${tone(agent.id)}" data-owner-id="${agent.id}" aria-pressed="${agent.id === selected}">
        <span class="avatar">${marker(tab, agent.id, 18)}</span>
        <span><strong>${escape(agent.name)}${drafts.has(agent.id) ? ' *' : ''}</strong><small>${role}</small></span>
      </button>`
    }).join('')}
    <button class="new-profile">${icon('plus')}${escape(labels.create)}${drafts.has('') ? ' *' : ''}</button>`
    for (const row of panel.querySelectorAll('button')) row.onclick = () => render(row.dataset.ownerId ?? '')
  }

  function render(id = selected) {
    selected = id
    if (!tab.workflow || !tab.profiles) return
    const saved = tab.profiles.find(agent => agent.id === id)
    const profile = drafts.get(id) ?? structuredClone(saved ?? { id, name: '', instructions: '', values: {}, revision: null })
    const label = profile.name || labels.create
    view.innerHTML = `<div class="project-sheet">
      <div class="side-panel"></div>
      <div class="detail-panel ${tone(id)}">
        <form class="profile-form">
          <div class="heading">
            <div class="profile-title"><span class="avatar">${marker(tab, id, 20)}</span>
              <h1 data-owner>${escape(label)}</h1>${id === 'project' ? '<span class="owner-mark">Supervisor</span>' : ''}</div>
            <div class="actions">
              <button type="button" class="discard" ${drafts.has(id) ? '' : 'hidden'}>Discard</button>
              <button class="primary" type="submit">${icon('save')}${escape(labels.save)}</button>
            </div>
          </div>
          <div class="profile-fields">
            <label>Name<input name="displayName" aria-label="Name" value="${escape(profile.name)}" required></label>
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
      for (const owner of view.querySelectorAll('[data-owner]')) owner.textContent = name.value || labels.create
      file.textContent = '.vibe/agents/' + (id || profile.newId || '<agent-id>') + '/AGENT.md'
    }
    function changed() {
      if (!drafts.has(id)) {
        drafts.set(id, profile)
        discard.hidden = false
        tab.profileDirty = true
        sidebar()
        updateStart()
      }
    }
    name.oninput = () => {
      profile.name = name.value
      if (!id) profile.newId = newId(profile.name, tab.profiles)
      display()
      changed()
    }
    text.oninput = () => {
      profile.instructions = text.value
      changed()
    }
    function reset() {
      drafts.delete(id)
      tab.profileDirty = !!drafts.size
      updateStart()
    }
    discard.onclick = () => {
      reset()
      render(id || 'project')
    }
    choices(form, fields, profile.values, changed)
    const sessions = view.querySelector('.sessions')
    if (saved) mountSessions(tab, sessions, profile)
    else sessions.innerHTML = '<p>Save this profile to add assignments.</p>'
    display()
    form.onsubmit = async event => {
      event.preventDefault()
      view.inert = true
      const current = request
      try {
        const result = await api(path + '/profiles/' + (id || profile.newId), profile)
        if (request !== current) return
        if (saved) tab.profiles[tab.profiles.indexOf(saved)] = result
        else tab.profiles.push(result)
        if (id === 'project') tab.agent = { value: result.instructions, revision: result.fileRevision }
        reset()
        render(result.id)
        tab.refreshAssignments?.()
        notify(result.warning ? labels.saved + '. ' + result.warning : labels.saved, !!result.warning)
      } catch (error) {
        form.querySelector('.error').textContent = error.message
      } finally {
        view.inert = false
      }
    }
  }

  tab.renderProfiles = render
  tab.updateSessionList = sidebar
  tab.refreshProfiles = async () => {
    const current = ++request
    const plugin = tab.editor
    tab.view.querySelector('.agent').hidden = !!plugin || tab.page !== 'workflow'
    if (!plugin) {
      tab.refreshAssignments?.()
      return
    }
    const endpoint = 'projects/' + tab.id + '/plugins/' + plugin.id
    if (path !== endpoint) {
      path = endpoint
      selected = 'project'
      tab.profiles = null
      view.replaceChildren()
    }
    labels = plugin.assignments
    if (!byPlugin.has(plugin.id)) byPlugin.set(plugin.id, new Map())
    drafts = byPlugin.get(plugin.id)
    tab.profileDirty = !!drafts.size
    try {
      const result = await api(path + '/editor')
      if (request !== current) return
      fields = result.fields
      tab.profiles = result.profiles
      const supervisor = result.profiles.find(item => item.id === 'project')
      tab.agent = { value: supervisor.instructions, revision: supervisor.fileRevision }
      if (tab.page === tab.editorPage) render()
      tab.refreshAssignments?.()
      updateStart()
    } catch (error) {
      if (request !== current) return
      tab.profiles = null
      view.innerHTML = `<p class="error">${escape(error.message)}</p>`
    }
  }
}
