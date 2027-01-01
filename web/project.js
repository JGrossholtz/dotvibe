import { mountProjectPlugins, pluginNotices } from './plugins.js'
import { activePackages } from './plugin-fields.js'
import { mountEditor } from './editor.js'
import { mountRuns } from './runs.js'
import { mountNotifications } from './notifications.js'
import { mountProfiles } from './profile-editor.js'
import { api, escape, icon, notify, pathIcon } from './ui.js'

export function mountProject(tab) {
  const { view, id, root } = tab
  view.innerHTML = `
    <div class="heading project-bar">
      <div class="project-name">
        <div class="page-tabs" role="tablist" aria-label="Project views">
          <button role="tab" data-page="workflow" aria-selected="true">${icon('flow')}Workflow</button>
          <button role="tab" data-page="runs" aria-selected="false">${icon('history')}Runs</button>
        </div>
        <small title="${escape(root)}">${escape(root)}</small>
      </div>
      <div class="actions">
        <span class="save-state"></span>
        <button class="plugins" aria-label="Plugins" title="Project plugins" disabled>${icon('plugin')}<span>Plugins</span></button>
        <button class="agent" disabled>${icon('agent')}Agent</button>
        <button class="save" aria-label="Save workflow" disabled>${icon('save')}<span>Save workflow</span></button>
        <button class="primary start" disabled>${icon('play', 16)}Start</button>
      </div>
    </div>
    <div class="plugin-notices"></div>
    <div class="workspace"></div>
    <div class="profiles-page" hidden></div>
    <div class="plugin-page" hidden></div>
    <div class="runs-page" hidden></div>
    <dialog class="plugins-dialog" aria-label="Project plugins">
      <div class="heading">
        <h2>Project plugins</h2>
        <button class="icon" aria-label="Close dialog">${icon('x')}</button>
      </div>
      <p>Enable plugins for <strong>${escape(tab.name)}</strong>. Enabling installs the package from your local catalog if needed.</p>
      <p class="error error-message" role="alert"></p>
      <div class="plugin-list"></div>
    </dialog>
    <dialog class="agent-dialog" aria-label="Supervising agent">
      <form>
        <div class="heading">
          <h2>Supervising agent</h2>
          <button type="button" class="icon" aria-label="Close dialog">${icon('x')}</button>
        </div>
        <p>These instructions apply to every step in this project.</p>
        <label>Instructions<textarea placeholder="Describe the agent's role and how it should work…" rows="9"></textarea></label>
        <small class="file-path">.vibe/agents/project/AGENT.md</small>
        <p class="error" role="alert"></p>
        <footer>
          <button type="button" class="cancel">Cancel</button>
          <button class="primary" type="submit">Save agent</button>
        </footer>
      </form>
    </dialog>
    <dialog class="start-dialog" aria-label="Start workflow">
      <div class="heading">
        <h2>Start workflow</h2>
        <button class="icon" aria-label="Close dialog">${icon('x')}</button>
      </div>
      <section class="launchers" hidden></section>
      <p>Paste this prompt into your agent in the project folder.</p>
      <button type="button" class="root" title="Copy project path" aria-label="Copy project path ${escape(root)}">
        ${icon('folder')}<span class="path-value">${escape(root)}</span><span role="status"></span>
      </button>
      <label class="track"><input type="checkbox">Track this run</label>
      <pre></pre>
      <p role="alert" class="error"></p>
      <footer>
        <button class="cancel">Close</button>
        <button class="primary">${icon('copy')}Copy</button>
      </footer>
    </dialog>`

  const pages = new Map()
  const panel = view.querySelector('.plugin-page')
  tab.refreshPages = () => {
    const runs = view.querySelector('[data-page=runs]')
    for (const button of view.querySelectorAll('[data-page^="plugin-"]')) button.remove()
    pages.clear()
    tab.editorPage = null
    tab.editor = null
    for (const plugin of tab.plugins) {
      if (!plugin.enabled || !plugin.projectTab) continue
      const { title, icon } = plugin.projectTab
      const key = 'plugin-' + plugin.id
      pages.set(key, plugin)
      if (plugin.assignments) {
        tab.editorPage = key
        tab.editor = plugin
      }
      const button = document.createElement('button')
      button.setAttribute('role', 'tab')
      button.setAttribute('aria-selected', tab.page === key)
      button.dataset.page = key
      button.innerHTML = pathIcon(icon) + escape(title)
      button.onclick = () => tab.showPage(key)
      runs.before(button)
    }
    if (tab.page.startsWith('plugin-') && !pages.has(tab.page)) tab.showPage('workflow')
    tab.refreshProfiles()
  }
  tab.showPage = (page, agent) => {
    tab.page = page
    for (const button of view.querySelectorAll('[data-page]')) {
      button.setAttribute('aria-selected', button.dataset.page === page)
    }
    view.querySelector('.workspace').hidden = page !== 'workflow'
    view.querySelector('.profiles-page').hidden = page !== tab.editorPage
    view.querySelector('.runs-page').hidden = page !== 'runs'
    panel.hidden = !pages.has(page) || page === tab.editorPage
    view.querySelector('.save').hidden = view.querySelector('.save-state').hidden = page === 'runs' || !panel.hidden
    view.querySelector('.agent').hidden = !!tab.editor || page !== 'workflow'
    view.querySelector('.start').hidden = page !== 'workflow'
    if (page === tab.editorPage) tab.renderProfiles(agent)
    if (!panel.hidden) {
      const { id: plugin, projectTab } = pages.get(page)
      panel.innerHTML = `<section class="detail-panel"><h2>${escape(projectTab.title)}</h2><pre></pre></section>`
      const content = panel.querySelector('pre')
      api('projects/' + id + '/plugins/' + plugin + '/view').then(({ text }) => {
        content.textContent = text
      }).catch(error => {
        content.className = 'error'
        content.textContent = error.message
      })
    }
    if (page === 'runs') tab.refreshRuns()
    if (page === 'workflow') tab.refreshNotifications()
  }
  for (const button of view.querySelectorAll('[data-page]')) {
    button.onclick = () => tab.showPage(button.dataset.page)
  }
  tab.page = 'workflow'
  mountRuns(tab)
  mountNotifications(tab)
  const updateStart = setupStart(tab)
  mountProfiles(tab, updateStart)
  mountProjectPlugins(tab, updateStart)
  mountEditor(tab, updateStart)

  const button = view.querySelector('.agent')
  const dialog = view.querySelector('.agent-dialog')
  const field = dialog.querySelector('textarea')
  const error = dialog.querySelector('.error')
  const path = 'projects/' + id + '/agent'

  function showAgent(data) {
    tab.agent = data
    updateStart()
    button.disabled = false
    button.classList.toggle('configured', !!data.value.trim())
  }
  api(path).then(showAgent).catch(err => notify(err.message, true))

  button.onclick = () => {
    error.textContent = ''
    field.value = tab.agent.value
    dialog.showModal()
    field.focus()
  }
  for (const close of dialog.querySelectorAll('button[type=button]')) {
    close.onclick = () => dialog.close()
  }
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault()
    if (!field.value.trim()) {
      error.textContent = 'Instructions are required.'
      field.focus()
      return
    }
    const save = dialog.querySelector('button[type=submit]')
    save.disabled = true
    try {
      showAgent(await api(path, { value: field.value, revision: tab.agent.revision }))
      dialog.close()
      const warning = tab.agent.warning
      notify(warning ? 'Agent saved. ' + warning : 'Agent saved', !!warning)
    } catch (err) {
      error.textContent = err.message
    } finally {
      save.disabled = false
    }
  }
}

function setupStart(tab) {
  const start = tab.view.querySelector('.start')
  const dialog = tab.view.querySelector('.start-dialog')
  const prompt = dialog.querySelector('pre')
  const path = dialog.querySelector('.root')
  const pathStatus = path.querySelector('[role=status]')
  const copy = dialog.querySelector('.primary')
  const error = dialog.querySelector('.error')

  function resetCopy() {
    pathStatus.innerHTML = icon('copy', 15)
    copy.innerHTML = icon('copy') + 'Copy'
    error.textContent = ''
  }

  let starting = false
  function supervisor() {
    return tab.editor && tab.profiles?.find(profile => profile.id === 'project')
  }

  function selectedLauncher() {
    const agent = supervisor()
    if (!agent?.values.model || agent.startManually) return
    return tab.plugins?.find(p => p.enabled && p.launcher && p.id === agent.values.provider)
  }

  function update() {
    const blocked = pluginNotices(tab)
    const hint = tab.pluginError ? 'Retry the plugin check first.'
      : !tab.plugins ? 'Checking project plugins.'
      : blocked ? 'Enable the required plugins first.'
      : tab.editor && !supervisor() && tab.plugins.some(p => p.enabled && p.launcher) ? 'Waiting for supervisor settings.'
      : tab.editor && tab.profileDirty ? 'Save or discard profile changes first.'
      : !tab.agent?.value.trim() ? 'Save supervisor instructions first.'
      : !tab.workflow?.value.steps.length ? 'Add a step to your workflow.'
      : tab.dirty ? 'Save your workflow first.' : ''
    const provider = selectedLauncher()
    start.title = hint || (provider
      ? 'Start with ' + provider.name + '. Codex CLI can edit this project and uses your signed-in ChatGPT allowance.'
      : 'Open the startup prompt')
    start.disabled = starting || !!hint
    tab.view.querySelector('.agent').classList.toggle('required', !tab.agent?.value.trim() && !!tab.workflow?.value.steps.length)
  }

  start.onclick = async () => {
    if (starting) return
    const reviewed = supervisor()
    const selected = selectedLauncher()
    starting = start.disabled = true
    try {
      const { files, revision, revisions, packages, dialogueLanguage, launchers = {}, supervisorRevision,
        context = [], stepPrompts = [], delegated, ignoredPlugins = [], fallbackSteps = [] } = await api('projects/' + tab.id + '/start')
      if (JSON.stringify(packages) !== JSON.stringify(activePackages(tab.plugins))) {
        await tab.refreshPlugins()
        throw new Error('Project plugins changed. Review the workflow and select Start again.')
      }
      if (tab.dirty || tab.workflow.revision !== revisions.workflow || tab.agent.revision !== revisions.agent) {
        throw new Error('The project has changed. Check your edits and reload before starting.')
      }
      if (supervisorRevision !== undefined &&
          (tab.profileDirty || reviewed?.revision !== supervisorRevision || supervisor()?.revision !== supervisorRevision)) {
        throw new Error('The supervisor changed. Review the saved profile and reload before starting.')
      }
      const requestId = crypto.randomUUID()
      const launch = async provider => {
        const result = await api('projects/' + tab.id + '/plugins/' + provider.id + '/launch',
          { requestId, revision: launchers[provider.id] })
        if (dialog.open) dialog.close()
        tab.openRun(result.id)
      }
      if (selected && launchers[selected.id]) {
        await launch(selected)
        return
      }
      const extra = context.length ? '\n\n' + context.join('\n\n') + '\n\n' : ' '
      const ignored = ignoredPlugins.length ? 'Ignore plugin data for ' + ignoredPlugins.join(', ') + '. ' : ''
      const fallback = fallbackSteps.length ? 'Use the main session for steps ' + fallbackSteps.join(', ') + '. ' : ''
      const additions = stepPrompts.length ? 'Apply these additions only to the matching step IDs.\n\n' +
        stepPrompts.map(item => 'Step ' + item.id + '\n' + item.text).join('\n\n') + '\n\n' : ''
      const standard = `You supervise this workflow. Follow the instructions in \`${files.agent}\`.
Read \`${files.workflow}\` and start at \`entry\`. Run the current step's prompt.
Check the transitions whose \`source\` is this step. If exactly one condition is met, run its transition prompt and follow its \`target\`.
Otherwise stop and explain why. Finish at \`end\`.${extra}${ignored}${fallback}${additions}Report in ${dialogueLanguage}.`
      const track = dialog.querySelector('.track input')
      track.checked = track.disabled = delegated
      const protocol = delegated ? `Before each step, run dotvibe run resolve RUN STEP with its step ID. Use the returned prompt and instructions.
For self, do the work yourself. For create, start a separate conversation and run dotvibe run bind RUN INSTANCE PROVIDER SESSION with the returned instanceId, tool and exact session ID before advancing.
For resume, reuse the same provider and session ID. If this fails, pause without replacing the conversation.
` : ''
      track.onchange = () => {
        prompt.textContent = track.checked ? `You supervise this workflow. In the registered project, run dotvibe run begin --revision ${revision} once. Add --provider TOOL --session ID if you know your own session ID. Stop on failure.
Use the returned run ID for RUN. Work in its folder. Read the frozen supervisor and workflow files at the returned paths. Begin at entry.
${protocol}Perform the current step. Check only its outgoing transitions. If exactly one condition holds, run its prompt once and record dotvibe run advance RUN TRANSITION_ID with the selected exit ID. Follow its target until end.
On ambiguity or failure, run dotvibe run pause RUN "reason" and explain the blocker.${extra}Report in ${dialogueLanguage}.` : standard
        resetCopy()
      }
      track.onchange()
      const direct = dialog.querySelector('.launchers')
      const providers = reviewed?.values.model || reviewed?.startManually ? [] : tab.plugins.filter(p => p.enabled && p.launcher && launchers[p.id])
      direct.hidden = !providers.length
      direct.innerHTML = `<strong>Start a tracked run</strong>
        <p>Codex CLI can edit this project and uses your signed-in ChatGPT allowance.</p>
        <div class="actions"></div><div role="alert" class="error"></div>`
      const actions = direct.querySelector('.actions')
      for (const provider of providers) {
        const button = document.createElement('button')
        button.innerHTML = icon('play') + 'Run with ' + escape(provider.name)
        actions.append(button)
        button.onclick = async () => {
          actions.inert = true
          button.disabled = true
          const issue = direct.querySelector('.error')
          issue.textContent = ''
          try {
            await launch(provider)
          } catch (error) {
            issue.textContent = error.message
          } finally {
            actions.inert = false
            button.disabled = false
          }
        }
      }
      dialog.showModal()
    } catch (err) {
      if (err.status === 409) await tab.refreshPlugins()
      notify(err.message, true)
    } finally {
      starting = false
      update()
    }
  }
  path.onclick = async () => {
    resetCopy()
    try {
      await navigator.clipboard.writeText(tab.root)
      pathStatus.innerHTML = icon('check', 15) + 'Path copied'
    } catch {
      window.getSelection().selectAllChildren(path.querySelector('.path-value'))
      error.textContent = 'Clipboard unavailable. Copy the path manually.'
    }
  }
  copy.onclick = async () => {
    resetCopy()
    try {
      await navigator.clipboard.writeText(prompt.textContent)
      copy.innerHTML = icon('check') + 'Copied'
    } catch {
      error.textContent = 'Select the prompt and copy it manually.'
    }
  }
  dialog.querySelector('.icon').onclick = dialog.querySelector('.cancel').onclick = () => dialog.close()
  return update
}
