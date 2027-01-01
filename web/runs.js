import { api, escape, icon, notify } from './ui.js'

const labels = { running: 'Running', paused: 'Paused', completed: 'Completed' }
const title = run => '#' + run.number + ' ' + run.title
const time = date => new Date(date).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })
const status = run => `<span class="run-status ${escape(run.status)}">${labels[run.status]}</span>`

function sessionList(run) {
  return Object.entries(run.instances).map(([id, instance]) => {
    const session = run.sessions[id]
    const main = id === 'primary'
    const name = run.agentNames?.[instance.agent] || (instance.agent === 'project' ? 'Supervisor' : instance.agent)
    const detail = session ? session.provider + ' · ' + session.providerSessionId
      : main ? 'Original conversation' : 'Not started'
    return `<div class="run-session">
      <span class="owner-mark ${instance.agent === 'project' ? '' : 'delegate'}">
        ${icon(instance.agent === 'project' ? 'agent' : 'code', 14)}
        ${escape(name)} / ${escape(instance.name ?? 'Main')}</span>
      ${main ? '<small>Supervisor</small>' : ''}<code>${escape(detail)}</code>
    </div>`
  }).join('')
}

function showDialog(view, title, body, prompt) {
  const dialog = document.createElement('dialog')
  dialog.className = 'run-dialog'
  dialog.innerHTML = `<div class="heading"><h2>${title}</h2>
    <button class="icon" aria-label="Close dialog">${icon('x')}</button></div>${body}`
  dialog.setAttribute('aria-label', title)
  if (prompt) {
    dialog.insertAdjacentHTML('beforeend', `<pre>${escape(prompt)}</pre>
      <footer><button class="primary">${icon('copy')}Copy</button></footer>`)
    const copy = dialog.querySelector('.primary')
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(prompt)
        copy.innerHTML = icon('check') + 'Copied'
      } catch {
        copy.textContent = 'Select the prompt to copy it'
      }
    }
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclose = () => dialog.remove()
  view.append(dialog)
  dialog.showModal()
  return dialog
}

function continueRun(tab, run, endpoint, provider) {
  const dialog = showDialog(tab.view, 'Resume run', `<p>${escape(run.note)}</p>
    <p>Continue the original supervisor conversation in <code>${escape(run.folder)}</code>.</p>
    <label>Reply to supervisor<textarea required></textarea></label>
    <p class="error" role="alert"></p>
    <footer><button class="primary">${icon('play')}Continue with ${escape(provider.name)}</button></footer>`)
  const answer = dialog.querySelector('textarea')
  const submit = dialog.querySelector('.primary')
  answer.focus()
  submit.onclick = async () => {
    if (!answer.reportValidity()) return
    submit.disabled = true
    try {
      await api(endpoint + '/plugins/' + provider.id + '/launch', { answer: answer.value, updatedAt: run.updatedAt })
      dialog.close()
      tab.refreshRuns()
    } catch (error) {
      dialog.querySelector('.error').textContent = error.message
      submit.disabled = false
    }
  }
}

function resume(view, run) {
  const session = run.sessions.primary
  const prompt = `Continue this workflow in the original supervisor conversation.
Run dotvibe run resume ${run.id} in the working folder. Confirm the current step is ${run.currentStep}.
Read the returned frozen workflow and supervisor instructions. Continue from that step using the saved sessions and the original progress commands. If anything differs or a session cannot resume, pause and explain why.`
  showDialog(view, 'Resume run', `<p>${session
    ? 'Open the original supervisor session in ' + escape(session.provider) + ' and paste this prompt.'
    : 'No session ID was recorded. Return to the original supervisor conversation manually and paste this prompt.'}</p>
    ${session ? '<code>' + escape(session.providerSessionId) + '</code>' : ''}
    <h3>Working folder</h3><code>${escape(run.folder)}</code>`, prompt)
}

function stepInfo(container, plugin, { text = '', command, chatUrl }, run) {
  // A thread ID is known before the provider releases its writer lock.
  if (command && run.launch && run.status === 'running') {
    command = undefined
    if (container.classList.contains('progress-note')) {
      text = [text, 'Chat will be available when this run pauses or finishes.'].filter(Boolean).join('\n')
    }
  }
  if (!text.trim() && !command) return
  container.insertAdjacentHTML('beforeend', `<div class="step-info"><strong>${escape(plugin.name)}</strong>
    ${text.trim() ? `<p>${escape(text)}</p>` : ''}
    ${command ? `<div class="command">
      <span aria-hidden="true">$</span><code>${escape(command)}</code>
      <button class="icon" data-copy aria-label="Copy session command" title="Copy session command">${icon('copy')}</button>
      ${chatUrl ? `<a href="${escape(chatUrl)}" rel="noreferrer" title="Open this conversation in the desktop app on this device">Open chat${icon('external', 15)}</a>` : ''}
    </div>` : ''}
  </div>`)
}

async function stepViews(panel, plugins, endpoint, run, history, refresh) {
  const slot = history ? 'stepHistory' : 'currentStep'
  const path = history ? '/step-history' : '/current-step'
  const container = panel.querySelector(history ? '.run-history' : '.progress-note')
  const sources = plugins.filter(p => p.enabled && p[slot])
  const results = await Promise.all(sources.map(async plugin => {
    try {
      const result = await api(endpoint + '/plugins/' + plugin.id + path)
      return { plugin, result }
    } catch (error) {
      return { plugin, error }
    }
  }))
  if (!panel.isConnected) return
  const stale = results.some(({ result, error }) => error ? error.status === 409
    : !history && (result.stepId !== run.currentStep || result.visit !== run.history.length + 1))
  if (stale && refresh) return refresh()
  const visits = new Map()
  if (history) {
    for (const row of panel.querySelectorAll('[data-visit]')) visits.set(Number(row.dataset.visit), row)
  }
  for (const { plugin, result, error } of results) {
    if (error) {
      container.insertAdjacentHTML('beforeend', `<p class="step-info error">${escape(plugin.name)} · ${escape(error.message)}</p>`)
    } else if (history) {
      for (const item of result.items) {
        const row = visits.get(item.visit)
        if (row && item.stepId === run.history[item.visit - 1].stepId) stepInfo(row, plugin, item, run)
      }
    } else if (result.stepId === run.currentStep && result.visit === run.history.length + 1) {
      stepInfo(container, plugin, result, run)
    }
  }
}

async function pluginViews(container, plugins, endpoint) {
  const sources = plugins.filter(p => p.enabled && p.runData && p.view)
  const panels = await Promise.all(sources.map(async plugin => {
    try {
      const { text } = await api(endpoint + '/plugins/' + plugin.id + '/view')
      if (!text.trim()) return ''
      return `<details><summary>${escape(plugin.name)} · ${escape(plugin.view)}</summary><pre>${escape(text)}</pre></details>`
    } catch (error) {
      return `<p class="error">${escape(plugin.name)} · ${escape(error.message)}</p>`
    }
  }))
  if (panels.some(Boolean)) container.innerHTML = '<h2>Run reports</h2>' + panels.join('')
}

function exitSummary(entry) {
  return `<div class="run-exit">${escape(entry.condition)} ${icon('right', 14)} ${escape(entry.targetTitle)}</div>`
}

function previousSteps(run) {
  const entries = run.status === 'completed' ? run.history.slice(0, -1) : run.history
  const notice = run.historyIncomplete ? 'Earlier steps were not recorded for this run.'
    : entries.length ? '' : 'No previous steps yet.'
  return `<section class="run-history" aria-label="Previous steps">
    <h2>Previous steps</h2>
    <ol>${entries.toReversed().map(entry => `<li data-visit="${entry.visit}">
      <div class="heading"><h3>${escape(entry.title)}</h3>
        <time datetime="${escape(entry.completedAt)}">${time(entry.completedAt)}</time></div>
      ${exitSummary(entry)}
      ${entry.note ? `<p>${escape(entry.note)}</p>` : ''}
    </li>`).join('')}</ol>
    ${notice ? `<small>${notice}</small>` : ''}
  </section>`
}

function runDetails(tab, panel, run, endpoint, refresh) {
  const instructions = run.files.filter(file => file.endsWith('/AGENT.md')).length
  const final = run.status === 'completed' && run.history.at(-1)
  panel.innerHTML = `<div class="heading"><div>
    <div class="run-title"><h1>${escape(title(run))}</h1>${status(run)}</div>
    <small>Updated ${time(run.updatedAt)}</small></div>
    ${run.status === 'paused' ? `<button class="primary resume" ${run.problem ? 'disabled' : ''}>${icon('play')}Resume</button>` : ''}
    </div>
    <div class="progress-note"${final ? ` data-visit="${final.visit}"` : ''}>
      <small>${run.status === 'completed' ? 'Final step' : 'Current step'}</small>
      <h2>${escape(run.stepTitle)}</h2>
      ${final ? exitSummary(final) : ''}
      ${run.note ? `<p>${escape(run.note)}</p>` : ''}
      ${run.supervisorChatUrl ? `<p><a href="${escape(run.supervisorChatUrl)}" rel="noreferrer">Open supervisor chat ${icon('external', 14)}</a> or use Resume to reply.</p>` : ''}
      ${run.problem && run.note !== run.problem ? `<p class="error">${escape(run.problem)}</p>` : ''}
    </div>
    ${previousSteps(run)}
    <section class="run-plugins"></section>
    <section class="run-configuration" aria-label="Run configuration">
      <h2>Run configuration</h2>
      <div class="run-location"><div><small>${icon('folder', 15)} Working folder</small>${escape(run.folder)}</div>
        ${run.branch ? `<div><small>${icon('flow', 15)} Git branch</small>${escape(run.branch)}</div>` : ''}</div>
      <h3>Agents and sessions</h3>${sessionList(run)}
      <div class="heading"><div><h3>Workflow snapshot</h3><small>Revision ${escape(run.workflowRevision.slice(0, 8))} ·
        ${instructions} agent instruction file${instructions === 1 ? '' : 's'}</small></div>
        <button class="snapshot">${icon('document')}View workflow snapshot</button></div>
      <small>Run ID · ${escape(run.id)}</small>
    </section>`
  if (run.sessionActions) {
    for (const row of panel.querySelectorAll('.progress-note, [data-visit]')) {
      const step = row.dataset.visit ? run.history[row.dataset.visit - 1].stepId : run.currentStep
      stepInfo(row, { name: 'Session' }, run.sessionActions[step], run)
    }
  }
  panel.querySelector('.snapshot').onclick = async () => {
    try {
      const files = await api(endpoint + '/snapshot')
      const body = Object.entries(files).map(([file, text]) => `<h3>${escape(file)}</h3><pre>${escape(text)}</pre>`).join('')
      showDialog(tab.view, 'Workflow snapshot', body)
    } catch (error) { notify(error.message, true) }
  }
  const button = panel.querySelector('.resume')
  if (button) {
    const provider = tab.plugins?.find(p => p.enabled && p.launcher && p.id === run.launch?.provider)
    if (!run.launch) button.onclick = () => resume(tab.view, run)
    else if (provider && run.sessions.primary) button.onclick = () => continueRun(tab, run, endpoint, provider)
    else {
      button.disabled = true
      button.title = provider ? 'No supervisor session was recorded.' : 'Enable the original provider to continue.'
    }
  }
  if (run.status !== 'completed') stepViews(panel, tab.plugins ?? [], endpoint, run, false, refresh)
  if (run.history.length) stepViews(panel, tab.plugins ?? [], endpoint, run, true, refresh)
  pluginViews(panel.querySelector('.run-plugins'), tab.plugins ?? [], endpoint)
}

export function mountRuns(tab) {
  const page = tab.view.querySelector('.runs-page')
  const path = 'projects/' + tab.id + '/runs'
  let selected
  let version = 0

  tab.openRun = id => {
    selected = id
    tab.showPage('runs')
  }

  let timer
  function poll(request, updatedAt, previous) {
    timer = setTimeout(async () => {
      if (request !== version || tab.page !== 'runs' || !page.isConnected) return
      try {
        const latest = await api(path + '/' + selected)
        if (request !== version) return
        if (latest.updatedAt !== updatedAt || latest.status !== previous) return tab.refreshRuns()
        poll(request, updatedAt, previous)
      } catch {
        if (request === version) tab.refreshRuns()
      }
    }, 1000)
  }

  tab.refreshRuns = async (retry = true) => {
    clearTimeout(timer)
    const request = ++version
    try {
      const items = await api(path)
      if (request !== version) return
      if (!items.some(run => run.id === selected)) selected = items[0]?.id
      page.innerHTML = `<div class="project-sheet">
        <div class="side-panel">
          <div class="heading"><h2>Project runs</h2>
            <button class="icon" aria-label="Refresh" title="Refresh">${icon('refresh')}</button></div>
          ${items.map(run => `<button class="run-item" data-id="${escape(run.id)}" aria-pressed="${selected === run.id}">
            <span><strong>${escape(title(run))}</strong>${status(run)}</span>
            <span><small>${escape(run.stepTitle)}</small><small>${time(run.updatedAt)}</small></span></button>`).join('')}
        </div><div class="detail-panel"></div></div>`
      page.querySelector('.icon').onclick = tab.refreshRuns
      const panel = page.querySelector('.detail-panel')
      if (!selected) {
        panel.innerHTML = `<div class="no-runs">${icon('history', 28)}<h2>No runs yet</h2>
          <p>Open Workflow and choose Start. Select Track this run and paste the prompt into your supervisor.</p>
          <button>${icon('flow')}Open workflow</button></div>`
        panel.querySelector('button').onclick = () => tab.showPage('workflow')
        return
      }
      for (const button of page.querySelectorAll('.run-item')) {
        button.onclick = () => {
          selected = button.dataset.id
          tab.refreshRuns()
        }
      }
      const endpoint = path + '/' + selected
      const run = await api(endpoint)
      if (request !== version) return
      if (run.launch && (run.status === 'running' || run.launch.chat)) poll(request, run.updatedAt, run.status)
      page.querySelector('[aria-pressed=true] .run-status').outerHTML = status(run)
      runDetails(tab, panel, run, endpoint, retry && (() => {
        if (request === version) tab.refreshRuns(false)
      }))
    } catch (error) {
      if (request !== version) return
      const panel = page.querySelector('.detail-panel') || page
      panel.innerHTML = `<p class="error">${escape(error.message)}</p><button>Retry</button>`
      panel.querySelector('button').onclick = tab.refreshRuns
    }
  }
}
