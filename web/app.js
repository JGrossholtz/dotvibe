import { refreshCatalog } from './plugins.js'
import { showPluginConfiguration } from './plugin-configuration.js'
import { mountProject } from './project.js'
import { api, copy, escape, icon, notify } from './ui.js'

const home = document.querySelector('#home')
const pluginPage = document.querySelector('#plugin-configuration')
const nav = document.querySelector('nav')
const list = document.querySelector('#projects')
const configuration = document.querySelector('#configuration')
const language = document.querySelector('#dialogue-language')
const apply = configuration.querySelector('button')
const setup = document.querySelector('#setup')
const tabs = new Map()
let projects = []
let active = ''
const command = `<span aria-hidden="true">$</span><code>dotvibe init</code>
  <button type="button" class="icon" data-copy aria-label="Copy command">${icon('copy')}</button>`

async function refresh() {
  document.querySelector('#plugins').hidden = true
  try {
    projects = await api('projects')
    list.innerHTML = projects.length ? projects.map(({ id, name, root, available }) => `
      <button class="project" data-id="${id}" aria-label="Open ${escape(name)}" ${available ? '' : 'disabled'}>
        <span class="folder">${icon('folder', 22)}</span>
        <span class="info"><strong>${escape(name)}</strong><small>${escape(root)}</small></span>
        ${available ? icon('right', 19) : '<span>Unavailable</span>'}
      </button>${available ? '' : `<div class="reconnect">
        <span>Moved this project? Run this in the new folder.</span>
        <code>dotvibe reconnect ${escape(id)}</code>
        <button class="icon" data-copy aria-label="Copy reconnect command for ${escape(name)}">${icon('copy')}</button>
      </div>`}`).join('') : `
      <div class="empty dotted">
        <div class="illustration" aria-hidden="true">
          <span>${icon('list', 18)}</span><i></i>
          <span>${icon('code', 18)}</span><i></i>
          <span>${icon('check', 18)}</span>
        </div>
        <h2>No projects yet</h2>
        <p>Run this command in your project folder, then refresh.</p>
        <div class="command">${command}</div>
      </div>`
    document.querySelector('.connection').classList.remove('offline')
    refreshCatalog()
    if (language.value === language.defaultValue && document.activeElement !== language) updateConfiguration()
  } catch (error) {
    document.querySelector('.connection').classList.add('offline')
    if (error.status === 401) configuration.hidden = true
    list.textContent = error.message
  }
}

async function updateConfiguration(changes) {
  if (language.disabled) return
  language.disabled = apply.disabled = true
  try {
    const data = await api('configuration', changes)
    language.defaultValue = language.value = data.dialogueLanguage
    configuration.hidden = false
    if (changes) notify('Configuration saved')
  } catch (error) {
    if (!changes) configuration.hidden = true
    notify(error.message, true)
  } finally {
    language.disabled = apply.disabled = false
  }
}

configuration.onsubmit = event => {
  event.preventDefault()
  updateConfiguration({ dialogueLanguage: language.value })
}

function renderTabs() {
  nav.innerHTML = `<button role="tab" data-id="" aria-selected="${!active}">${icon('home')}Home</button>
    <div class="project-tabs">` +
    [...tabs].map(([id, tab]) => `<div class="tab">
      <button role="tab" data-id="${id}" aria-selected="${active === id}" title="${escape(tab.root)}">
        ${icon('folder')}<span>${escape(tab.name)}</span>
      </button>
      <button class="icon close" data-close="${id}" aria-label="Close ${escape(tab.name)}">${icon('x', 14)}</button>
    </div>`).join('') + '</div>'
  nav.querySelector('[aria-selected=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function activate(id, plugin) {
  if (tabs.has(id)) tabs.get(id).refreshPlugins()
  else if (id) {
    const project = projects.find(p => p.id === id)
    if (!project?.available) {
      notify('Project unavailable. Check the folder and refresh Home.', true)
      id = ''
    } else {
      const view = document.createElement('section')
      document.querySelector('main').append(view)
      const tab = { ...project, view }
      tabs.set(id, tab)
      mountProject(tab)
    }
  }
  active = id
  home.hidden = !!active || !!plugin
  pluginPage.hidden = !plugin
  if (plugin) showPluginConfiguration(pluginPage, plugin)
  else pluginPage.replaceChildren()
  for (const [key, tab] of tabs) tab.view.hidden = active !== key
  refreshNotifications()
  document.title = (plugin ? 'Plugin configuration' : tabs.get(active)?.name || 'Home') + ' · dotvibe'
  if (!plugin) history.replaceState(null, '', active ? '/projects/' + active : '/')
  renderTabs()
}

function showHome() {
  activate('')
  refresh()
}

document.querySelector('.brand').onclick = event => {
  event.preventDefault()
  showHome()
}
nav.onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  const { close, id } = button.dataset
  if (close) {
    const tab = tabs.get(close)
    if ((tab.dirty || tab.hasProfileDrafts()) && !confirm('Discard unsaved changes in ' + tab.name + '?')) return
    tab.view.remove()
    tabs.delete(close)
    if (active === close) showHome()
    else renderTabs()
  } else if (id) activate(id)
  else showHome()
}
list.onclick = event => {
  const item = event.target.closest('.project')
  if (item) activate(item.dataset.id)
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-copy]')
  if (button) copy(button.parentElement.querySelector('code').textContent)
  const link = event.target.closest('.configure-plugin, .back-to-plugins')
  if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (link.classList.contains('back-to-plugins')) {
    if (history.state?.fromPlugins) history.back()
    else showHome()
  } else {
    history.pushState({ fromPlugins: true }, '', link.pathname)
    openRoute()
  }
})
document.querySelector('#refresh').innerHTML = icon('refresh')
document.querySelector('#refresh').onclick = refresh
document.querySelector('#add-project').insertAdjacentHTML('afterbegin', icon('plus'))
document.querySelector('#add-project').onclick = () => setup.showModal()
setup.querySelector('.command').innerHTML = command
setup.onclose = refresh

function refreshNotifications() {
  if (!document.hidden) tabs.get(active)?.refreshNotifications()
}

setInterval(refreshNotifications, 3000)
document.addEventListener('visibilitychange', refreshNotifications)

window.addEventListener('beforeunload', event => {
  if ([...tabs.values()].some(tab => tab.dirty || tab.hasProfileDrafts())) {
    event.preventDefault()
    event.returnValue = true
  }
})

function openRoute() {
  const [, view, id] = location.pathname.split('/')
  if (view === 'plugins') activate('', id)
  else activate(view === 'projects' ? id : '')
}

await refresh()
window.addEventListener('popstate', () => {
  openRoute()
  if (!home.hidden) refreshCatalog()
})
openRoute()
