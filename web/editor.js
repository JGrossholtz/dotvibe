import { mountStepFields, stepBadges } from './plugins.js'
import { cleanupPlan, inactiveContributions, withoutUnavailable } from './plugin-fields.js'
import { notificationZones } from './notifications.js'
import { assignment, sessionField } from './assignments.js'
import { setupCanvas } from './canvas.js'
import { drawDiagram, stepIcon } from './diagram.js'
import { addExit, appendStep, displaySteps, editItem, linearPath, moveStep, removeExit, removeStep } from './routes.js'
import { api, escape, icon, notify } from './ui.js'

const labels = { title: 'Title', prompt: 'Text', condition: 'Exit condition', target: 'Destination' }

function field(name, placeholder) {
  const attrs = `name="${name}" aria-label="${labels[name]}" placeholder="${placeholder}"`
  return `<label>${labels[name]}${name === 'prompt' ?
    `<textarea ${attrs} rows="5"></textarea>` : `<input ${attrs}>`}
    <span role="alert" class="error"></span></label>`
}

function exitFields(steps, exit, onCard, removable) {
  const options = steps.map((step, index) =>
    `<option value="${step.id}">${index + 1} · ${escape(step.title || 'Untitled step')}</option>`)
  return `<div class="exit" data-exit="${exit.id}">
    <label class="condition">${onCard ? '' : 'Exit condition'}
      <textarea rows="2" name="condition" aria-label="Exit condition" placeholder="When should the agent take this path?"></textarea>
      <span role="alert" class="error"></span>
    </label>
    <div class="destination">
      ${icon('transition')}
      <select name="target" aria-label="Destination" title="Destination">
        ${exit.target ? '' : '<option disabled value="">Choose destination</option>'}
        ${options.join('')}<option value="end">End</option>
      </select>
      ${onCard ? `<button class="edit-exit" data-item="${exit.id}" aria-label="Edit transition" title="Edit transition instructions">
          ${icon('document', 14)}Text</button>` : ''}
      ${removable ? `<button class="icon delete" data-action="remove-exit" title="Remove exit" aria-label="Remove exit">${icon('trash', 16)}</button>` : ''}
    </div>
    <span role="alert" class="error"></span>
  </div>`
}

function panel(graph, steps, selected) {
  const exit = graph.transitions.find(edge => edge.id === selected)
  const index = steps.findIndex(step => step.id === (exit?.source ?? selected))
  const step = steps[index]
  const exits = graph.transitions.filter(edge => edge.source === step.id)
  const name = exit ? 'Transition' : 'Step ' + String(index + 1).padStart(2, '0')
  const heading = `<div class="heading">
    <h2 class="tint-${index % 6}">
      <span class="symbol">${icon(exit ? 'transition' : stepIcon(index))}</span>${name}
    </h2>
    <button class="icon" data-action="close" aria-label="Close panel">${icon('x')}</button>
  </div>`
  if (exit) {
    return heading + `<button class="back" data-item="${step.id}">
      ${icon('back', 15)}<span>${escape(step.title || 'Untitled step')}</span></button>
      ${exitFields(steps, exit, false, false)}
      ${field('prompt', 'What should happen when this condition is met?')}`
  }
  return heading + `
    ${field('title', 'Name this step')}
    <div class="session-field"></div>
    ${field('prompt', 'What should the agent do?')}
    <div class="plugin-fields"></div>
    <div class="exit-heading"><h3>Exit conditions</h3>
      <button data-action="add-exit">${icon('plus', 15)}Add exit</button>
    </div>
    ${exits.map(edge => exitFields(steps, edge, true, exits.length > 1)).join('')}
    <div class="reorder">
      <button data-action="up" ${index === 0 ? 'disabled' : ''}>${icon('up', 15)}Move up</button>
      <button data-action="down" ${index === steps.length - 1 ? 'disabled' : ''}>${icon('down', 15)}Move down</button>
      <button class="icon delete" data-action="delete" title="Delete step" aria-label="Delete">${icon('trash')}</button>
    </div>`
}

function missingField(graph) {
  for (const step of graph.steps) {
    if (!step.title.trim()) return { id: step.id, key: 'title' }
    if (!step.prompt.trim()) return { id: step.id, key: 'prompt' }
    for (const exit of graph.transitions.filter(edge => edge.source === step.id)) {
      if (!exit.condition.trim()) return { id: step.id, exit: exit.id, key: 'condition' }
      if (!exit.target) return { id: step.id, exit: exit.id, key: 'target' }
      if (!exit.prompt.trim()) return { id: exit.id, key: 'prompt' }
    }
  }
}

export async function mountEditor(tab, updateStart) {
  const workspace = tab.view.querySelector('.workspace')
  const save = tab.view.querySelector('.save')
  const status = tab.view.querySelector('.save-state')
  const endpoint = 'projects/' + tab.id + '/workflow'
  try {
    tab.workflow = await api(endpoint)
  } catch (error) {
    workspace.innerHTML = `<div class="load-error"><h2>Cannot open workflow</h2><p>${escape(error.message)}</p></div>`
    return
  }
  const graph = tab.workflow.value
  let selected
  tab.savingWorkflow = false

  workspace.innerHTML = `
    <div class="canvas dotted">
      <div class="viewport">
        <div class="flow"></div>
      </div>
      <div class="canvas-tools">
        <button data-action="add" class="primary">${icon('plus')}Add step</button>
        <span class="counter"></span>
      </div>
    </div>
    <aside aria-label="Edit selection" hidden></aside>`
  const canvas = workspace.querySelector('.canvas')
  const flow = workspace.querySelector('.flow')
  const inspector = workspace.querySelector('aside')
  setupCanvas(canvas)

  function draw() {
    const count = graph.steps.length
    canvas.classList.toggle('blank', !count)
    if (count) {
      drawDiagram(flow, displaySteps(graph), graph, selected, step => {
        const { above, badge } = stepBadges(tab, step)
        const icons = notificationZones(tab, step.id, above)
        return { card: [assignment(tab, step), badge], icons }
      })
    } else flow.innerHTML = `<div class="intro">
      <span class="symbol">${icon('flow', 24)}</span>
      <h2>Build your workflow</h2>
      <p>Add your first step to start planning the work.</p>
    </div>`
    workspace.querySelector('.counter').textContent = count === 1 ? '1 step' : count + ' steps'
    status.textContent = tab.dirty ? 'Unsaved changes' : tab.workflow.revision ? 'Saved' : ''
    save.disabled = !tab.dirty || tab.savingWorkflow
    updateStart()
  }

  function errorFor(input) {
    return input.name === 'target' ? input.parentElement.nextElementSibling : input.nextElementSibling
  }

  tab.changeStepField = (step, id, key, value) => {
    step.plugins ??= {}
    const fields = step.plugins[id] ??= {}
    if (value.trim()) fields[key] = value
    else delete fields[key]
    if (!Object.keys(fields).length) delete step.plugins[id]
    if (!Object.keys(step.plugins).length) delete step.plugins
    tab.dirty = true
    draw()
  }

  function displayPluginFields() {
    const container = inspector.querySelector('.plugin-fields')
    if (!container) return
    const step = graph.steps.find(item => item.id === selected)
    sessionField(tab, inspector.querySelector('.session-field'), step)
    mountStepFields(container, tab.plugins ?? [], step, tab.changeStepField)
  }

  tab.refreshPluginFields = () => {
    draw()
    displayPluginFields()
  }
  tab.refreshAssignments = () => {
    draw()
    const container = inspector.querySelector('.session-field')
    if (container) sessionField(tab, container, graph.steps.find(step => step.id === selected))
  }
  tab.changeSessions = () => {
    tab.dirty = true
    tab.refreshAssignments()
    if (tab.page === tab.editorPage) tab.updateSessionList()
  }

  function select(id) {
    selected = id
    draw()
    inspector.hidden = !id
    inspector.innerHTML = ''
    if (!id) return
    const steps = displaySteps(graph)
    const item = steps.find(step => step.id === id) || graph.transitions.find(edge => edge.id === id)
    inspector.innerHTML = panel(graph, steps, selected)
    inspector.scrollTop = 0
    const text = inspector.querySelector('[name=prompt]')
    text.parentElement.classList.toggle('automatic', !!item.autoPrompt)
    for (const input of inspector.querySelectorAll('input,textarea,select')) {
      const field = input.name
      const exitId = input.closest('[data-exit]')?.dataset.exit
      const owner = exitId ? graph.transitions.find(edge => edge.id === exitId) : item
      input.value = owner[field]
      input.oninput = () => {
        errorFor(input).textContent = ''
        input.removeAttribute('aria-invalid')
        editItem(graph, owner, field, input.value)
        if (item.autoPrompt) text.value = item.prompt
        else text.parentElement.classList.remove('automatic')
        if (field === 'title') {
          const index = steps.indexOf(item)
          for (const select of inspector.querySelectorAll('select[name=target]')) {
            select.querySelector(`option[value="${item.id}"]`).textContent = `${index + 1} · ${item.title || 'Untitled step'}`
          }
        }
        tab.dirty = true
        if (field === 'target' && displaySteps(graph).some((step, index) => step !== steps[index])) {
          select(id)
          inspector.querySelector(`[data-exit="${exitId}"] select`).focus()
        } else draw()
      }
    }
    displayPluginFields()
    flow.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  workspace.onclick = event => {
    const button = event.target.closest('button,[data-item]')
    if (!button) {
      if (canvas.contains(event.target) && selected) select(null)
      return
    }
    if (button.dataset.item) return select(button.dataset.item)
    const action = button.dataset.action
    if (action === 'close') return select(null)
    let id = selected
    if (action === 'add') {
      if (!linearPath(graph)) notify('Choose this step as a destination from another step to connect it.')
      id = appendStep(graph)
    } else if (action === 'add-exit') {
      addExit(graph, id)
    } else if (action === 'remove-exit') {
      if (!confirm('Remove this exit and its instructions?')) return
      removeExit(graph, button.closest('[data-exit]').dataset.exit)
    } else if (action === 'up' || action === 'down') {
      moveStep(graph, id, action === 'up' ? -1 : 1)
    } else if (action === 'delete') {
      if (!confirm('Delete this step and its outgoing transitions?')) return
      removeStep(graph, id)
      id = null
    } else return
    tab.dirty = true
    select(id)
    if (action === 'add') inspector.querySelector('input').focus()
    if (action === 'add-exit') [...inspector.querySelectorAll('[name=condition]')].at(-1).focus()
  }

  let unconfirmedSave
  async function saveDraft(retry = true) {
    // Another tab or a lost response may have already saved this draft.
    if (unconfirmedSave) {
      const current = await api(endpoint)
      const pending = unconfirmedSave
      unconfirmedSave = null
      if (current.revision && JSON.stringify(current.value) === pending.saved) {
        tab.workflow.revision = current.revision
        if (JSON.stringify(graph) === pending.draft) return current
      } else if (current.revision !== tab.workflow.revision) {
        throw new Error('Workflow changed on disk. Your edits are still in this tab.')
      }
    }
    const inactive = tab.plugins && !tab.pluginError ? inactiveContributions(graph, tab.plugins) : []
    try {
      return await api(endpoint, { ...tab.workflow, cleanup: cleanupPlan(inactive) })
    } catch (error) {
      if (error.status === 412) {
        await tab.refreshPlugins()
        throw error
      }
      if (!(error instanceof TypeError) && error.status !== 409) throw error
      const expected = withoutUnavailable(graph, inactive)
      unconfirmedSave = { draft: JSON.stringify(graph), saved: JSON.stringify(expected) }
      if (retry) return saveDraft(false)
      throw error
    }
  }

  save.onclick = async () => {
    const missing = missingField(graph)
    if (missing) {
      tab.showPage('workflow')
      select(missing.id)
      const row = missing.exit ? inspector.querySelector(`[data-exit="${missing.exit}"]`) : inspector
      const input = row.querySelector(`[name=${missing.key}]`)
      errorFor(input).textContent = labels[missing.key] + ' is required.'
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      return
    }
    tab.savingWorkflow = true
    save.disabled = true
    workspace.inert = true
    tab.view.querySelector('.sessions')?.setAttribute('inert', '')
    try {
      const result = await saveDraft()
      tab.workflow.revision = result.revision
      tab.dirty = false
      if (JSON.stringify(result.value) !== JSON.stringify(graph)) {
        Object.assign(graph, result.value)
        select(selected)
        if (tab.page === tab.editorPage) tab.renderProfiles()
      }
      tab.refreshNotifications()
      notify(result.warning ? 'Workflow saved. ' + result.warning : 'Workflow saved', !!result.warning)
    } catch (error) {
      notify(error instanceof TypeError
        ? 'Could not confirm the save. Keep this tab open and try Save workflow again.'
        : error.message, true)
    } finally {
      tab.savingWorkflow = false
      workspace.inert = false
      tab.view.querySelector('.sessions')?.removeAttribute('inert')
      draw()
    }
  }
  tab.refreshDiagram = draw
  draw()
  tab.refreshNotifications()
  if (tab.page === tab.editorPage) tab.renderProfiles()
}
