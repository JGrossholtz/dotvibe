import { api, escape, icon, notify } from './ui.js'

export async function showPluginConfiguration(container, id) {
  const page = document.createElement('div')
  page.className = 'page'
  page.innerHTML = `<a class="back-to-plugins" href="/">${icon('back')} Back to plugins</a>
    <div class="error" role="alert"></div>`
  container.replaceChildren(page)
  container.scrollTop = 0
  const error = page.querySelector('.error')
  const path = 'plugins/' + id + '/configuration'
  let config
  try {
    config = await api(path)
  } catch (err) {
    error.textContent = err.message
    return
  }
  if (!page.isConnected) return
  error.textContent = config.problem ?? ''
  const form = document.createElement('form')
  form.innerHTML = `<div class="config-heading">
    <span class="plugin-icon">${icon('plugin', 23)}</span>
    <h1 tabindex="-1">${escape(config.name)} configuration</h1>
    </div>
    <p>These settings apply to every project where you enable this plugin.</p>
    <div class="config-fields">
      ${Object.entries(config.fields).map(([key, field]) => `<div>
        <label for="config-${key}">${escape(field.label)}</label>
        ${field.description ? `<p id="help-${key}">${escape(field.description)}</p>` : ''}
        <input id="config-${key}" name="${key}" type="${field.type}" autocomplete="off"
          ${field.description ? `aria-describedby="help-${key}"` : ''} value="${escape(config.values[key] ?? '')}">
      </div>`).join('')}
    </div>
    <footer><p>Stored in plain text on this computer. Keep secrets out of these fields.</p>
      <button type="submit" class="primary">${icon('save')}Save configuration</button></footer>`
  page.append(form)
  form.querySelector('h1').focus()
  form.onsubmit = async event => {
    event.preventDefault()
    error.textContent = ''
    form.inert = true
    try {
      const values = Object.fromEntries(new FormData(form))
      config = await api(path, { values, revision: config.revision })
      if (page.isConnected) notify('Configuration saved')
    } catch (err) {
      error.textContent = err.message
    } finally {
      form.inert = false
    }
  }
}
