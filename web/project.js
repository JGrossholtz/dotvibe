import { mountEditor } from './editor.js'
import { api, escape, icon, notify } from './ui.js'

export function mountProject(tab) {
  const { view, id, root } = tab
  view.innerHTML = `
    <div class="heading project-bar">
      <div class="project-name">
        <h1>${icon('flow', 20)} Workflow</h1>
        <small title="${escape(root)}">${escape(root)}</small>
      </div>
      <div class="actions">
        <span class="save-state"></span>
        <button class="agent" disabled>${icon('agent')}Agent</button>
        <button class="save" aria-label="Save workflow" disabled>${icon('save')}Save workflow</button>
      </div>
    </div>
    <div class="workspace"></div>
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
    </dialog>`

  mountEditor(tab)

  const button = view.querySelector('.agent')
  const dialog = view.querySelector('.agent-dialog')
  const field = dialog.querySelector('textarea')
  const error = dialog.querySelector('.error')
  const path = 'projects/' + id + '/agent'

  function showAgent(data) {
    tab.agent = data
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
      notify('Agent saved')
    } catch (err) {
      error.textContent = err.message
    } finally {
      save.disabled = false
    }
  }
}
