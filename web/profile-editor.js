import { validKey } from './plugin-fields.js'
import { marker, mountSessions, ownedBy, tone } from './assignments.js'
import { api, escape, icon, notify } from './ui.js'

function choices(panel, fields, values, changed, { inherited, manual } = {}) {
  const value = (field, source = values) => field.groupKey && source[field.key]
    ? source[field.groupKey] + '/' + source[field.key] : source[field.key] || ''
  const byKey = new Map(fields.map(field => [field.key, field]))
  const controls = []
  for (const field of fields) {
    if (inherited && !field.stepOverride) continue
    const label = document.createElement('label')
    label.innerHTML = `<span>${escape(field.label)} <span class="choice-warning"></span></span>
      <select aria-label="${escape(field.label)}"></select><small class="choice-help" role="status"></small>`
    panel.append(label)
    const select = label.querySelector('select')
    controls.push({ field, select })
    select.onchange = () => {
      if (field.groupKey) {
        const [group, item] = select.value.split('/')
        values[field.groupKey] = group
        values[field.key] = item || ''
      } else values[field.key] = select.value
      refresh(field.key)
      changed(field.key)
    }
  }

  function refresh(changedKey) {
    for (const { field, select } of controls) {
      const parent = byKey.get(field.dependsOn)
      const key = parent && value(parent, inherited ?? values)
      const items = parent ? (Object.hasOwn(field.options, key) ? field.options[key] : []) : field.options
      const available = items.some(item => item.value === value(field))
      const reset = value(field) && !available && parent && field.dependsOn === changedKey
      if (reset) values[field.key] = ''
      const current = value(field)
      let fallback = 'Default'
      const base = inherited?.[field.key]
      if (base) {
        const label = items.find(item => item.value === base)?.label
        fallback = 'Default (' + (label || base) + ')'
      }
      select.replaceChildren(new Option(fallback, ''))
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
      const locked = manual?.checked && (field.key === 'model' || field.dependsOn === 'model')
      select.disabled = locked || (!items.length && !(inherited && current))
      const unavailable = current && !available ? field.unavailable : ''
      let warning, help
      if (!parent) warning = items.length ? unavailable : field.empty
      else if (!parent.options.length) warning = inherited && parent.empty
      else if (inherited && key && !parent.options.some(item => item.value === key)) warning = parent.unavailable
      else if (reset) help = field.reset
      else if (unavailable) help = unavailable
      else if (!key) help = field.waiting
      else if (!items.length) help = field.fixed
      select.parentElement.querySelector('.choice-warning').textContent = warning ?? ''
      select.parentElement.querySelector('.choice-help').textContent = help ?? ''
    }
  }
  if (manual) manual.onchange = () => {
    refresh()
    changed()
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
  tab.hasProfileDrafts = () => [...byPlugin.values()].some(drafts => drafts.size)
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
    const canChooseStart = id === 'project' && fields.some(field => field.key === 'model' && field.groupKey === 'provider')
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
          ${canChooseStart ? '<label class="track"><input type="checkbox" name="manual">Start manually</label>' : ''}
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
    const manual = form.elements.manual
    if (manual) manual.checked = profile.startManually
    function changed() {
      if (manual) profile.startManually = manual.checked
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
    choices(form.querySelector('.profile-fields'), fields, profile.values, changed, { manual })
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
  tab.renderOverrides = (container, step, agent) => {
    const saved = tab.profiles?.find(profile => profile.id === agent)
    if (!saved) return
    const id = tab.editor.id
    const values = { ...step.plugins?.[id] }
    choices(container, fields, values, key => tab.changeStepField(step, id, key, values[key]), { inherited: saved.values })
  }
  tab.updateSessionList = sidebar
  tab.refreshProfiles = async () => {
    const current = ++request
    const plugin = tab.editor
    tab.view.querySelector('.agent').hidden = !!plugin || tab.page !== 'workflow'
    if (!plugin) return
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
