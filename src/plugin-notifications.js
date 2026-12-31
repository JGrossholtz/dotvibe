import { load, revision } from './files.js'
import { validIcon, validTextColor } from './plugin-sources.js'
import { pluginError } from './plugins.js'
import { runPositions } from './run-store.js'

const cache = new Map()
const keys = new Set(['stepId', 'runId', 'label', 'text', 'textColor', 'shape', 'shapeColor', 'icon'])

function valid(item, steps, runs) {
  return steps.has(item?.stepId) && Object.keys(item).every(key => keys.has(key)) &&
    (item.runId === undefined || runs.get(item.runId) === item.stepId) &&
    typeof item.label === 'string' && item.label.trim() && item.label.length <= 512 &&
    (item.text === undefined || (typeof item.text === 'string' && item.text.trim() && item.text.length <= 32)) &&
    (item.icon === undefined || validIcon(item.icon)) && (item.shape === undefined || validIcon(item.shape)) &&
    validTextColor(item.textColor) && validTextColor(item.shapeColor) && (item.shape || item.icon || item.text)
}

export async function notifications(project, info, state, readOnly) {
  const workflow = load(project.root, 'workflow')
  const runs = runPositions(project).filter(run => run.workflowRevision === workflow.revision)
    .map(({ id, number, title, status, currentStep }) => ({ id, number, title, status, currentStep }))
  // Avoid starting a worker for every poll when none of its inputs changed.
  const key = project.id + '/' + info.id
  const signature = revision(JSON.stringify([info.approval, info.settings, state, workflow.revision, runs]))
  const last = cache.get(key)
  if (last?.signature === signature) return last.response

  const steps = workflow.value.steps.map(step => ({
    id: step.id, title: step.title, fields: step.plugins?.[info.id] ?? {}
  }))
  const result = await readOnly(project, info, {
    type: 'notifications', name: '', input: '', settings: info.settings, state: JSON.parse(state ?? '{}'), steps, runs
  })
  const ids = new Set(steps.map(step => step.id))
  const positions = new Map(runs.map(run => [run.id, run.currentStep]))
  if (!Array.isArray(result.notifications) || !result.notifications.every(item => valid(item, ids, positions))) {
    throw pluginError('Invalid step notifications from ' + info.name + '.')
  }
  const response = { revision: workflow.revision, notifications: result.notifications }
  cache.set(key, { signature, response })
  return response
}
