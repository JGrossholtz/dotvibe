import { api, escape, icon, notify } from './ui.js'

const catalog = document.querySelector('#plugins')

function summary(plugin, project) {
  const { id, name, version, description, error } = plugin
  const label = (project ? 'Enable ' : 'Install ') + name
  const checked = project ? plugin.enabled : plugin.installed
  return `<label class="plugin-summary">
    <span class="plugin-icon">${icon('plugin', 20)}</span>
    <span class="plugin-info"><strong>${escape(name)}</strong>
      ${version ? `<small>v${escape(version)}</small>` : ''}
      <span class="${error ? 'error' : ''}">${escape(error || description || id)}</span>
    </span>
    <input type="checkbox" aria-label="${escape(label)}" ${checked ? 'checked' : ''} ${error ? 'disabled' : ''}>
  </label>`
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
    list.innerHTML = plugins.length ? plugins.map(plugin =>
      `<div class="plugin-card">${summary(plugin, false)}</div>`).join('') : emptyCatalog()
    list.querySelectorAll('input').forEach((box, index) => {
      const plugin = plugins[index]
      box.onchange = async () => {
        box.disabled = true
        try {
          await api('plugins/' + plugin.id, { installed: box.checked })
          notify(plugin.name + (box.checked ? ' installed' : ' uninstalled'))
          await refreshCatalog()
        } catch (error) {
          box.checked = !box.checked
          notify(error.message, true)
        } finally {
          box.disabled = false
        }
      }
    })
  } catch (error) {
    catalog.hidden = true
    notify(error.message, true)
  }
}

function controls(plugin) {
  const fields = Object.entries(plugin.fields)
  const actions = Object.entries(plugin.actions)
  return `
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
    tab.refreshPluginFields?.()
    updateStart()
    open.disabled = false
  }

  function render() {
    list.replaceChildren()
    if (!tab.plugins.length) list.innerHTML = emptyCatalog()
    for (const plugin of tab.plugins) {
      const card = document.createElement('div')
      card.className = 'plugin-card'
      card.innerHTML = summary(plugin, true) + (plugin.enabled ? controls(plugin) : '')
      list.append(card)
      const checkbox = card.querySelector('input[type=checkbox]')
      checkbox.onchange = () => tab.setPlugin(plugin.id, checkbox.checked)
      if (plugin.enabled) mountControls(card, plugin, path + '/' + plugin.id)
    }
  }

  tab.refreshPlugins = async () => {
    const request = ++version
    try {
      const plugins = await api(path)
      if (request === version) update(plugins)
    } catch (err) {
      if (request === version) notify(err.message, true)
    }
  }
  tab.setPlugin = async (id, enabled) => {
    const request = ++version
    list.inert = true
    error.textContent = ''
    try {
      const plugins = await api(path + '/' + id, { enabled })
      if (request === version) update(plugins)
    } catch (err) {
      if (dialog.open) error.textContent = err.message
      else notify(err.message, true)
    } finally {
      if (dialog.open) render()
      list.inert = false
    }
  }
  open.onclick = async () => {
    error.textContent = ''
    await tab.refreshPlugins()
    render()
    dialog.showModal()
  }
  dialog.querySelector('.icon').onclick = () => dialog.close()
  tab.refreshPlugins()
}
