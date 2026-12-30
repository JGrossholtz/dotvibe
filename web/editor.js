import { setupCanvas } from './canvas.js'
import { appendStep, editItem, linearPath, moveStep, removeStep } from './linear.js'
import { api, escape, icon, notify } from './ui.js'

const symbols = ['list', 'code', 'search', 'check', 'layers', 'document']
const labels = { title: 'Title', prompt: 'Text', condition: 'Exit condition' }

function card({ step, transition }, index, selected) {
  const title = escape(step.title || 'Untitled step')
  const label = escape(transition.condition || 'Set condition')
  return `<button class="step tint-${index % symbols.length}" data-item="${step.id}"
      aria-label="Step ${index + 1}: ${title}" aria-pressed="${selected === step.id}">
    <span class="card-top">
      <span class="symbol">${icon(symbols[index % symbols.length], 19)}</span>
      <span class="step-number">Step ${String(index + 1).padStart(2, '0')}</span>
    </span>
    <strong>${title}</strong>
    <span class="preview">${escape(step.prompt || 'Add instructions for this step')}</span>
  </button>
  <button class="edge" data-item="${transition.id}" aria-label="Transition: ${label}"
      aria-pressed="${selected === transition.id}" title="${label}">
    <span class="wire"></span><span class="edge-label"><span>${label}</span></span>
  </button>`
}

function field(name, placeholder) {
  const attrs = `name="${name}" aria-label="${labels[name]}" placeholder="${placeholder}"`
  return `<label>${labels[name]}${name === 'prompt' ?
    `<textarea ${attrs} rows="5"></textarea>` : `<input ${attrs}>`}
    <span role="alert" class="error"></span></label>`
}

function panel(path, index, isStep) {
  const { step, transition } = path[index]
  const target = path[index + 1]?.step
  const name = isStep ? 'Step ' + String(index + 1).padStart(2, '0') : 'Transition'
  const jump = (step) => `<button data-item="${step.id}">${escape(step.title || 'Untitled step')}</button>`
  return `<div class="heading">
    <h2 class="tint-${index % symbols.length}">
      <span class="symbol">${icon(isStep ? symbols[index % symbols.length] : 'transition')}</span>${name}
    </h2>
    <button class="icon" data-action="close" aria-label="Close panel">${icon('x')}</button>
  </div>
  ${isStep ? '' : `<div class="route">${jump(step)}${icon('right', 14)}${target ? jump(target) : '<span>End</span>'}</div>`}
  ${isStep ? field('title', 'Name this step') : field('condition', 'When should the agent take this path?')}
  ${field('prompt', isStep ? 'What should the agent do?' : 'What should happen when this condition is met?')}
  ${isStep ? `
    <div class="exit">
      ${field('condition', 'When should the agent take this path?')}
      <button class="jump" data-item="${transition.id}" aria-label="Edit transition" title="Edit transition">
        ${icon('transition')}<span>${target ? escape(target.title || 'Untitled step') : 'End'}</span>${icon('right')}
      </button>
    </div>
    <div class="reorder">
      <button data-action="up" ${index === 0 ? 'disabled' : ''}>${icon('up', 15)}Move up</button>
      <button data-action="down" ${!target ? 'disabled' : ''}>${icon('down', 15)}Move down</button>
      <button class="icon delete" data-action="delete" title="Delete step" aria-label="Delete">${icon('trash')}</button>
    </div>` : ''}`
}

function missingField(path) {
  for (const { step, transition } of path) {
    if (!step.title.trim()) return { id: step.id, key: 'title' }
    if (!step.prompt.trim()) return { id: step.id, key: 'prompt' }
    if (!transition.condition.trim()) return { id: step.id, key: 'condition' }
    if (!transition.prompt.trim()) return { id: transition.id, key: 'prompt' }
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
  let path = linearPath(graph)
  let saving = false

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
    canvas.classList.toggle('blank', !path.length)
    flow.innerHTML = path.length ?
      path.map((pair, i) => card(pair, i, selected)).join('') +
        `<span class="end">${icon('flag', 15)}End</span>` :
      `<div class="intro">
        <span class="symbol">${icon('flow', 24)}</span>
        <h2>Build your workflow</h2>
        <p>Add your first step to start planning the work.</p>
      </div>`
    workspace.querySelector('.counter').textContent = path.length === 1 ? '1 step' : path.length + ' steps'
    status.textContent = tab.dirty ? 'Unsaved changes' : tab.workflow.revision ? 'Saved' : ''
    save.disabled = !tab.dirty || saving
    updateStart()
  }

  function select(id) {
    selected = id
    draw()
    inspector.hidden = !id
    inspector.innerHTML = ''
    if (!id) return
    const index = path.findIndex(pair => pair.step.id === id || pair.transition.id === id)
    const { step, transition } = path[index]
    const item = id === step.id ? step : transition
    inspector.innerHTML = panel(path, index, item === step)
    const text = inspector.querySelector('textarea')
    text.parentElement.classList.toggle('automatic', !!item.autoPrompt)
    for (const input of inspector.querySelectorAll('input,textarea')) {
      const field = input.name
      const owner = field === 'condition' ? transition : item
      input.value = owner[field]
      input.oninput = () => {
        input.nextElementSibling.textContent = ''
        input.removeAttribute('aria-invalid')
        editItem(path, owner, field, input.value)
        if (item.autoPrompt) text.value = item.prompt
        else text.parentElement.classList.remove('automatic')
        tab.dirty = true
        draw()
      }
    }
    flow.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  workspace.onclick = event => {
    const button = event.target.closest('button')
    if (!button) {
      if (canvas.contains(event.target) && selected) select(null)
      return
    }
    if (button.dataset.item) return select(button.dataset.item)
    const action = button.dataset.action
    if (action === 'close') return select(null)
    let id = selected
    if (action === 'add') id = appendStep(graph)
    else if (action === 'up' || action === 'down') moveStep(graph, id, action === 'up' ? -1 : 1)
    else if (action === 'delete') {
      if (!confirm('Delete this step and its outgoing transition?')) return
      removeStep(graph, id)
      id = null
    } else return
    path = linearPath(graph)
    tab.dirty = true
    select(id)
    if (action === 'add') inspector.querySelector('input').focus()
  }

  let unconfirmedSave
  async function saveDraft(retry = true) {
    // A dropped response can hide a successful write. Check the original
    // draft before retrying, even if the user has since made more edits.
    if (unconfirmedSave) {
      const current = await api(endpoint)
      const pending = unconfirmedSave
      unconfirmedSave = null
      if (current.revision && JSON.stringify(current.value) === pending) {
        tab.workflow.revision = current.revision
        if (JSON.stringify(graph) === pending) return current
      } else if (current.revision !== tab.workflow.revision) {
        throw new Error('Workflow changed on disk. Your edits are still in this tab.')
      }
    }
    try {
      return await api(endpoint, tab.workflow)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      unconfirmedSave = JSON.stringify(graph)
      if (retry) return saveDraft(false)
      throw error
    }
  }

  save.onclick = async () => {
    const missing = missingField(path)
    if (missing) {
      select(missing.id)
      const input = inspector.querySelector(`[name=${missing.key}]`)
      input.nextElementSibling.textContent = labels[missing.key] + ' is required.'
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      return
    }
    saving = true
    save.disabled = true
    workspace.inert = true
    try {
      const result = await saveDraft()
      tab.workflow.revision = result.revision
      tab.dirty = false
      notify('Workflow saved')
    } catch (error) {
      notify(error instanceof TypeError
        ? 'Could not confirm the save. Keep this tab open and try Save workflow again.'
        : error.message, true)
    } finally {
      saving = false
      workspace.inert = false
      draw()
    }
  }
  draw()
}
