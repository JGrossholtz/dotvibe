import { inactiveContributions, stepContributions } from './plugin-fields.js'
import { api, escape, icon, notify, pathIcon, stepMarker } from './ui.js'

const catalog = document.querySelector('#plugins')

function summary(plugin, project) {
  const { id, name, version, description, error } = plugin
  const label = (project ? 'Enable ' : 'Install ') + name
  const checked = project ? plugin.enabled : plugin.installed
  const choices = plugin.offers?.map(item => item.error
    ? `<option disabled>${escape(item.source)} — ${escape(item.error)}</option>`
    : `<option value="${escape(item.source)}">${escape(item.name)} · v${escape(item.version)} — ${escape(item.source)}</option>`)
  return `<label class="plugin-summary">
    <span class="plugin-icon">${icon('plugin', 20)}</span>
    <span class="plugin-info"><strong>${escape(name)}</strong>
      ${version ? `<small>v${escape(version)}</small>` : ''}
      <span class="${error ? 'error' : ''}">${escape(error || description || (choices ? 'Multiple sources offer this plugin.' : id))}</span>
      ${plugin.source ? `<span class="plugin-origin">${icon('folder', 13)}${escape(plugin.source)}</span>` : ''}
    </span>
    <input type="checkbox" aria-label="${escape(label)}" ${checked ? 'checked' : ''} ${choices || (error && !checked) ? 'disabled' : ''}>
  </label>
  ${choices ? `<select class="source-choice" aria-label="Source for ${id}">
    <option value="">Choose a source…</option>${choices.join('')}</select>` : ''}`
}

function bindToggle(card, plugin, toggle) {
  const box = card.querySelector('input[type=checkbox]')
  const select = card.querySelector('.source-choice')
  if (select) select.onchange = () => { box.disabled = !select.value }
  box.onchange = () => toggle(box, select ? plugin.offers.find(item => item.source === select.value) : plugin)
}

function emptyCatalog() {
  return `<div class="plugin-empty">
    <span class="plugin-icon">${icon('plugin', 22)}</span>
    <div><strong>No plugins available</strong>
    <p>Add a trusted package to your local catalog, then refresh Home.</p></div>
  </div>`
}

export async function refreshCatalog() {
  const list = catalog.querySelector('.plugin-list')
  list.replaceChildren()
  try {
    const plugins = await api('plugins')
    catalog.hidden = false
    list.innerHTML = plugins.length ? plugins.map(plugin => {
      const link = plugin.installed && plugin.configuration && Object.keys(plugin.configuration).length
        ? `<a class="configure-plugin" href="/plugins/${plugin.id}/configuration">Configuration ${icon('right', 14)}</a>` : ''
      const problem = plugin.configurationProblem ? `<p class="error">${escape(plugin.configurationProblem)}</p>` : ''
      return `<div class="plugin-card">${summary(plugin, false)}${problem}${link}</div>`
    }).join('') : emptyCatalog()
    list.querySelectorAll('.plugin-card').forEach((card, index) => {
      bindToggle(card, plugins[index], async (box, plugin) => {
        box.disabled = true
        try {
          await api('plugins/' + plugin.id, { installed: box.checked, source: plugin.source })
          notify(plugin.name + (box.checked ? ' installed' : ' uninstalled'))
          await refreshCatalog()
        } catch (error) {
          box.checked = !box.checked
          notify(error.message, true)
        } finally {
          box.disabled = false
        }
      })
    })
  } catch (error) {
    catalog.hidden = true
    notify(error.message, true)
  }
}

function setupSources() {
  const dialog = document.querySelector('#plugin-sources')
  const input = dialog.querySelector('input')
  const list = dialog.querySelector('.source-list')
  const error = dialog.querySelector('.error')
  const controls = dialog.querySelectorAll('input, form button, .refresh-sources')
  const open = document.querySelector('#manage-sources')
  open.insertAdjacentHTML('afterbegin', icon('folder'))

  async function load(change) {
    error.textContent = ''
    for (const field of controls) field.disabled = true
    list.inert = true
    try {
      const sources = await api('plugin-sources', change)
      if (change?.add) input.value = ''
      list.innerHTML = sources.length ? sources.map(({ path, error }) => `
        <div class="source-row">
          ${icon('folder')}
          <div><span>${escape(path)}</span>${error ? `<p class="error">${escape(error)}</p>` : ''}</div>
          <button class="icon" aria-label="Remove ${escape(path)}" title="Remove folder">${icon('trash')}</button>
        </div>`).join('') : '<p>No additional folders.</p>'
      list.querySelectorAll('button').forEach((button, index) => {
        button.onclick = () => load({ remove: sources[index].path })
      })
      await refreshCatalog()
    } catch (err) {
      error.textContent = err.message
    } finally {
      for (const field of controls) field.disabled = false
      list.inert = false
    }
  }
  open.onclick = () => {
    dialog.showModal()
    load()
  }
  dialog.querySelector('.heading button').onclick = () => dialog.close()
  dialog.querySelector('.refresh-sources').onclick = () => load()
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault()
    load({ add: input.value.trim() })
  }
}

setupSources()

function controls(plugin) {
  const fields = Object.entries(plugin.fields)
  const actions = Object.entries(plugin.actions)
  return `
    ${fields.length || Object.keys(plugin.settings).length ? '<small>Disabling this plugin clears its project settings.</small>' : ''}
    ${fields.length ? `<form class="plugin-settings">
      ${fields.map(([key, label]) => `<label>${escape(label)}
        <input name="${key}" value="${escape(plugin.settings[key] ?? '')}"></label>`).join('')}
      <button type="submit">Save settings</button></form>` : ''}
    ${plugin.view ? `<section class="plugin-view"><h3>${escape(plugin.view)}</h3>
      <pre></pre></section>` : ''}
    ${actions.length ? `<div class="plugin-actions"><label>Action input<input></label>
      ${actions.map(([key, label]) => `<button class="primary" data-action="${key}">${escape(label)}</button>`).join('')}
    </div>` : ''}
    <p class="plugin-result" aria-live="polite"></p>`
}

function mountControls(card, plugin, path) {
  const output = card.querySelector('pre')
  const result = card.querySelector('.plugin-result')
  const form = card.querySelector('form')
  let lastView = 0

  async function refreshView() {
    if (!output) return
    const request = ++lastView
    try {
      const { text } = await api(path + '/view')
      if (request === lastView) output.textContent = text
    } catch (error) {
      if (request === lastView) output.textContent = error.message
    }
  }

  async function submit(endpoint, data) {
    card.inert = true
    try {
      const response = await api(endpoint, data)
      result.classList.remove('error')
      result.textContent = form && endpoint === path ? 'Settings saved' : response.text
      await refreshView()
    } catch (error) {
      result.classList.add('error')
      result.textContent = error.message
    } finally {
      card.inert = false
    }
  }

  if (form) form.onsubmit = event => {
    event.preventDefault()
    submit(path, { settings: Object.fromEntries(new FormData(form)) })
  }
  for (const button of card.querySelectorAll('[data-action]')) {
    button.onclick = () => submit(path + '/actions/' + button.dataset.action, {
      input: card.querySelector('.plugin-actions input').value
    })
  }
  refreshView()
}

export function mountProjectPlugins(tab, updateStart) {
  const path = 'projects/' + tab.id + '/plugins'
  const dialog = tab.view.querySelector('.plugins-dialog')
  const open = tab.view.querySelector('.plugins')
  const list = dialog.querySelector('.plugin-list')
  const error = dialog.querySelector('.error-message')
  let version = 0

  function update(plugins) {
    tab.plugins = plugins
    tab.pluginError = ''
    tab.refreshPages()
    tab.refreshPluginFields?.()
    tab.refreshNotifications()
    if (tab.page === 'runs') tab.refreshRuns()
    updateStart()
    open.disabled = false
  }

  function render(changedId) {
    if (!tab.plugins.length) {
      list.innerHTML = emptyCatalog()
      return
    }
    const cards = tab.plugins.map(plugin => {
      // Keep other active forms intact while the user toggles one plugin.
      if (changedId && changedId !== plugin.id && plugin.enabled) {
        const current = list.querySelector(`[data-active="${plugin.id}"]`)
        if (current) return current
      }
      const card = document.createElement('div')
      card.className = 'plugin-card'
      card.innerHTML = summary(plugin, true) + (plugin.enabled ? controls(plugin) : '')
      bindToggle(card, plugin, (box, offer) => setPlugin(plugin.id, { enabled: box.checked, source: offer.source }))
      if (plugin.enabled) {
        card.dataset.active = plugin.id
        mountControls(card, plugin, path + '/' + plugin.id)
      }
      return card
    })
    list.replaceChildren(...cards)
  }

  tab.refreshPlugins = async () => {
    const request = ++version
    try {
      const plugins = await api(path)
      if (request === version) update(plugins)
    } catch (err) {
      if (request !== version) return
      tab.pluginError = err.message
      open.disabled = true
      updateStart()
    }
  }
  async function setPlugin(id, change) {
    if (change.enabled === false && tab.editor?.id === id && tab.profileDirty) {
      error.textContent = 'Save or discard your draft before disabling this plugin.'
      render(id)
      return
    }
    const request = ++version
    list.inert = true
    error.textContent = ''
    try {
      const plugins = await api(path + '/' + id, change)
      if (request === version) update(plugins)
    } catch (err) {
      if (change.decline && err.status === 409) await tab.refreshPlugins()
      if (dialog.open) error.textContent = err.message
      else notify(err.message, true)
    } finally {
      if (dialog.open) render(id)
      list.inert = false
    }
  }
  const notices = tab.view.querySelector('.plugin-notices')
  notices.onclick = async event => {
    const button = event.target.closest('button')
    if (!button) return
    const { enable, decline } = button.dataset
    notices.inert = true
    try {
      if (button.hasAttribute('data-retry')) await tab.refreshPlugins()
      else if (button.hasAttribute('data-choose')) open.click()
      else if (decline) await setPlugin(decline, { decline: true })
      else await setPlugin(enable, { enabled: true, source: tab.plugins.find(item => item.id === enable)?.source })
    } finally {
      notices.inert = false
    }
  }
  open.onclick = async () => {
    error.textContent = ''
    await tab.refreshPlugins()
    if (tab.pluginError) return
    render()
    dialog.showModal()
  }
  dialog.querySelector('.icon').onclick = () => dialog.close()
  tab.refreshPlugins()
}

// A copied settings file is only a request. Warn before pruning unavailable data.
export function pluginNotices(tab) {
  const panel = tab.view.querySelector('.plugin-notices')
  if (tab.pluginError) {
    panel.innerHTML = `<div class="plugin-warning" role="alert">
      <strong aria-hidden="true">!</strong>
      <span>Could not check project plugins. ${escape(tab.pluginError)}</span>
      <button data-retry>Retry plugin check</button></div>`
    return true
  }
  if (!tab.plugins) return true
  const plugins = tab.plugins
  const missing = tab.workflow ? inactiveContributions(tab.workflow.value, plugins) : []
  const declineButton = plugin => plugin?.pending ? `<button data-decline="${plugin.id}">Not now</button>` : ''
  function enableButton(plugin) {
    if (plugin.offers) return '<button data-choose>Choose source</button>'
    return `<button data-enable="${plugin.id}">Enable ${escape(plugin.name)}</button>`
  }
  const titles = ids => escape(tab.workflow.value.steps.filter(step => ids.includes(step.id)).map(step => step.title).join(', '))
  const messages = missing.map(({ id, name, status, available, hint, fallbackSteps, fields, sessions }) => {
    const plugin = plugins.find(item => item.id === id)
    const fix = available ? enableButton(plugin) : escape(hint ?? 'Check the local catalog in Home.')
    const fallback = fallbackSteps.length ? ' The supervisor will handle ' + titles(fallbackSteps) + '.' : ''
    const data = [fields.length && 'fields on ' + titles(fields), sessions.length && 'sessions'].filter(Boolean)
    const effect = 'The next save will remove its ' + data.join(' and ') + '.'
    return `<div class="plugin-warning" role="alert">
      <strong aria-hidden="true">!</strong>
      <span>${escape(name)} is ${status}. ${effect}${fallback}</span>
      ${declineButton(plugin)}${fix}</div>`
  })
  for (const plugin of plugins.filter(item => item.pending)) {
    if (missing.some(item => item.id === plugin.id)) continue
    messages.push(`<div class="plugin-request">
      ${icon('plugin')}<span>Enable ${escape(plugin.name)} in this project? Settings were found in .vibe.</span>
      ${declineButton(plugin)}${enableButton(plugin)}</div>`)
  }
  panel.innerHTML = messages.join('')
  return false
}

export function stepBadges(tab, step) {
  const items = stepContributions(step, tab.plugins ?? []).filter(item => item.badge)
  const above = items.filter(item => item.placement === 'above')
  const badges = items.filter(item => item.placement !== 'above')
  if (!badges.length) return { above }
  const { name, icon: path, badge, textColor } = badges[0]
  const symbol = path ? pathIcon(path, 14) : icon('plugin', 14)
  const marker = stepMarker('step-badge', symbol, badge, textColor)
  marker.title = badges.map(item => item.name + ' · ' + item.badge).join('\n')
  marker.setAttribute('aria-label', name)
  if (badges.length > 1) {
    const count = document.createElement('small')
    count.textContent = '+' + (badges.length - 1)
    marker.append(count)
  }
  return { above, badge: marker }
}

export function mountStepFields(container, plugins, step, changed) {
  container.replaceChildren()
  for (const plugin of plugins) {
    if (!plugin.enabled || !Object.keys(plugin.stepFields).length) continue
    const group = document.createElement('fieldset')
    group.innerHTML = `<legend>${escape(plugin.name)}</legend>`
    const preview = document.createElement('div')
    preview.className = 'step-addition'
    function showAdditions() {
      preview.replaceChildren()
      for (const { prompt, textColor } of stepContributions(step, [plugin])) {
        if (!prompt) continue
        const text = document.createElement('p')
        text.textContent = prompt
        if (textColor) text.style.color = textColor
        preview.append(text)
      }
    }
    for (const [key, name] of Object.entries(plugin.stepFields)) {
      const label = document.createElement('label')
      label.textContent = name
      const input = document.createElement('input')
      input.value = step.plugins?.[plugin.id]?.[key] ?? ''
      input.oninput = () => {
        changed(step, plugin.id, key, input.value)
        showAdditions()
      }
      label.append(input)
      group.append(label)
    }
    showAdditions()
    group.append(preview)
    container.append(group)
  }
}
