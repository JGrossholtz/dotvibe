import { execFile } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load, readText } from './files.js'
import { inactiveContributions, withoutUnavailable } from './plugin-fields.js'
import { applyPluginFiles } from './plugin-files.js'
import { notifications } from './plugin-notifications.js'
import { activePlugin, listPlugins, pluginError, pluginFile } from './plugins.js'
import { resumeLinks } from './session-links.js'
import { home, writeAtomic } from './state.js'
import { readProgress, readSessions, readSnapshot } from './run-store.js'
import { parseWorkflow } from './workflow.js'

const worker = fileURLToPath(new URL('./plugin-worker.cjs', import.meta.url))

function run(info, request) {
  const { id } = info
  const entry = join(home, 'plugins', id, 'index.cjs')
  const args = ['--experimental-permission', '--allow-fs-read=' + entry, worker, entry]
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, args, {
      cwd: home, env: {}, timeout: 2500, killSignal: 'SIGKILL', maxBuffer: 512 * 1024
    }, (error, output) => {
      if (error) return reject(pluginError('Could not run plugin ' + id + '.'))
      try {
        const { result, error: message } = JSON.parse(output)
        if (message) return reject(pluginError(id + ' — ' + message))
        if (!result || typeof result !== 'object' || Array.isArray(result) ||
            (result.text !== undefined && typeof result.text !== 'string')) throw new Error()
        resolve(result)
      } catch {
        reject(pluginError('Invalid response from plugin ' + id + '.'))
      }
    })
    // An early exit is reported by execFile even if the request was still being sent.
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify({ ...request, configuration: info.userConfiguration }))
  })
}

export const operations = {
  view: info => info.view,
  action: (info, name) => Object.hasOwn(info.actions, name),
  command: (info, name) => Object.hasOwn(info.commands, name),
  event: (info, name) => info.events.includes(name),
  context: info => info.context,
  currentStep: info => info.currentStep,
  stepHistory: info => info.stepHistory,
  notifications: info => info.notifications
}

export const assignmentOperations = ['editor', 'profile', 'resolve']

export async function assignmentRequest(project, id, type, data) {
  const info = activePlugin(project, id)
  if (!info.assignments || !assignmentOperations.includes(type)) throw pluginError('Unknown assignment operation.', 404)
  return readOnly(project, info, { type, settings: info.settings, ...data })
}

// These calls return data to the host. A handler cannot issue writes or edit instructions.
async function readOnly(project, info, request) {
  const result = await run(info, request)
  if (activePlugin(project, info.id).approval !== info.approval) {
    throw pluginError('Plugin approval changed. Retry the action.', 409)
  }
  if (['files', 'directories', 'state', 'runData', 'instructions'].some(key => Object.hasOwn(result, key))) {
    throw pluginError('Read-only plugin operation.')
  }
  return result
}

export function pluginCommand(project, ref, name, args, runId) {
  const plugins = listPlugins(project)
  let selected = plugins.filter(plugin => plugin.enabled)
  if (ref !== undefined) {
    const exact = plugins.find(plugin => plugin.id === ref)
    selected = exact ? [exact] : selected.filter(plugin => plugin.alias === ref)
    if (selected.length > 1) throw pluginError('Ambiguous alias. Use a plugin ID.', 409)
    if (!selected.length) throw pluginError('Plugin is unavailable in this project.', 404)
    if (!selected[0].enabled) throw pluginError(ref + ' is disabled in this project.', 403)
  }
  if (name === undefined && runId === undefined) {
    const lines = selected.flatMap(plugin => Object.entries(plugin.commands).map(([command, description]) =>
      plugin.id + (plugin.alias ? ' (' + plugin.alias + ')' : '') + '  ' + command + '  ' + description))
    return { text: lines.join('\n') || 'No plugin commands available.' }
  }
  if (!ref || !name || !Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
    throw pluginError('Expected a plugin, a command and optional text arguments.')
  }
  return invoke(project, selected[0].id, 'command', name, args, [], runId)
}

function commandAssignments(project, id, record) {
  const saved = record ? parseWorkflow(readSnapshot(record)['skills.md']) : load(project.root, 'workflow').value
  const graph = record ? saved : withoutUnavailable(saved, inactiveContributions(saved, listPlugins(project)))
  return graph.steps.flatMap(step => {
    const { plugin, agent, name } = graph.instances[step.instance]
    const owner = plugin ?? record?.run.assignmentPlugin
    if (owner && owner !== id) return []
    return [{ stepId: step.id, instanceId: step.instance, agent, name, fields: step.plugins?.[id] ?? {} }]
  })
}

// Both actions use the same frozen binding. The ID stays out of plugin requests.
export function sessionActions(plugins, binding) {
  if (!binding) return {}
  const provider = plugins.find(plugin => plugin.enabled && plugin.id === binding.provider)
  const id = binding.providerSessionId
  if (!provider?.resumeCommand || /^-|\p{Cc}|\p{Cf}/u.test(id)) return {}
  const argument = /^[a-zA-Z0-9._:/-]+$/.test(id) ? id : "'" + id.replaceAll("'", "'\\''") + "'"
  const command = [...provider.resumeCommand, argument].join(' ')
  const template = provider.resumeLink
  const chatUrl = resumeLinks.get(template)?.test(id) ? template.replace('{sessionId}', id) : undefined
  return { command, chatUrl }
}

async function runStepView(project, info, record, request) {
  if (!record) throw pluginError('Choose a run to inspect its steps.')
  const { run } = record
  const history = request.type === 'stepHistory'
  if (history && !run.history.length) return { items: [] }
  if (!history && run.status === 'completed') return {}
  const graph = parseWorkflow(readSnapshot(record)['skills.md'])
  const steps = new Map(graph.steps.map(step => [step.id, step]))
  function fields(id) {
    const step = steps.get(id)
    if (!step) throw pluginError('Step missing from the workflow snapshot.')
    return { id, title: step.title, fields: step.plugins?.[info.id] ?? {} }
  }
  request.steps = history
    ? run.history.map(({ stepId, transitionId, completedAt }, index) =>
        ({ ...fields(stepId), visit: index + 1, transitionId, completedAt }))
    : [fields(run.currentStep)]
  const result = await readOnly(project, info, request)
  const latest = readProgress(project, run.id).run
  if (latest.updatedAt !== run.updatedAt || latest.currentStep !== run.currentStep ||
      latest.status !== run.status || latest.history.length !== run.history.length) {
    throw pluginError('The run changed. Refresh its details.', 409)
  }

  let sessions, plugins
  function contribution(stepId, item) {
    const response = { stepId, text: item.text ?? '' }
    const { instance } = steps.get(stepId)
    const owner = graph.instances[instance].plugin ?? run.assignmentPlugin
    if (item.sessionCommand === true && info.assignments && owner === info.id && run.bound.includes(instance)) {
      sessions ??= readSessions(record).sessions
      plugins ??= listPlugins(project)
      return { ...response, ...sessionActions(plugins, sessions[instance]) }
    }
    return response
  }
  if (!history) return { visit: request.visit, ...contribution(run.currentStep, result) }
  const { items = [] } = result
  if (!Array.isArray(items)) throw pluginError('Invalid step history items.')
  const seen = new Set()
  return { items: items.map(item => {
    const visit = item?.visit
    if (!Number.isInteger(visit) || visit < 1 || visit > run.history.length || seen.has(visit) ||
        (item.text !== undefined && typeof item.text !== 'string') ||
        (item.sessionCommand !== undefined && typeof item.sessionCommand !== 'boolean')) {
      throw pluginError('Invalid step history item.')
    }
    seen.add(visit)
    return { visit, ...contribution(run.history[visit - 1].stepId, item) }
  }) }
}

export async function invoke(project, id, type, name = '', input = '', steps = [], runId) {
  const info = activePlugin(project, id)
  if (typeof name !== 'string' || !Object.hasOwn(operations, type) || !operations[type](info, name)) {
    throw pluginError('Unknown plugin ' + type + '.', 404)
  }
  const args = type === 'command' ? (Array.isArray(input) ? input : [input]) : undefined
  if (args) input = args.join(' ')
  if (typeof input !== 'string') throw pluginError('Plugin input must be text.')
  const file = pluginFile(id, 'state.json')
  const original = readText(project.root, file)
  if (type === 'notifications') return notifications(project, info, original, readOnly)
  const record = runId === undefined ? null : readProgress(project, runId)
  const folder = record?.folder
  const report = 'plugins/' + id + '/state.json'
  const prior = folder && info.runData ? readText(folder, report) : undefined
  const request = {
    type, name, input, args, settings: info.settings, state: JSON.parse(original ?? '{}'), steps,
    assignments: type === 'command' && info.assignments ? commandAssignments(project, id, record) : undefined,
    run: prior === undefined ? undefined : { id: runId, data: JSON.parse(prior ?? '{}') }
  }
  if (record && (request.run || type === 'currentStep')) {
    const { history, status } = record.run
    request.visit = (status === 'completed' ? history.length : history.length + 1) || undefined
  }
  if (type === 'currentStep' || type === 'stepHistory') return runStepView(project, info, record, request)
  const result = await run(info, request)
  // A concurrent disable or uninstall takes effect even while a handler is running.
  if (activePlugin(project, id).approval !== info.approval) {
    throw pluginError('Plugin approval changed. Retry the action.', 409)
  }
  const projectWrite = result.state !== undefined || result.files !== undefined || result.directories !== undefined
  if (projectWrite || result.runData !== undefined) {
    if (type === 'view' || type === 'context') throw pluginError('Read-only plugin operation.')
    if (readText(project.root, file) !== original) throw pluginError('Plugin data changed. Retry the action.', 409)
    if (result.runData !== undefined) {
      if (prior === undefined || !result.runData || typeof result.runData !== 'object' || Array.isArray(result.runData)) {
        throw pluginError('Returning runData requires a run, an opt-in and a JSON object.')
      }
      if (readText(folder, report) !== prior) throw pluginError('Run data changed. Retry the action.', 409)
    }
    if (projectWrite) applyPluginFiles(project.root, id, result)
    if (result.state !== undefined) writeAtomic(join(project.root, file), JSON.stringify(result.state) + '\n')
    if (result.runData !== undefined) {
      const path = join(folder, report)
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      writeAtomic(path, JSON.stringify(result.runData) + '\n')
    }
  }
  return { text: result.text ?? '' }
}

// Saves have already committed. A subscriber failure must not invite a second write.
export async function publish(project, name, runId) {
  try {
    const listeners = listPlugins(project).filter(plugin => plugin.enabled && plugin.events.includes(name))
    const results = await Promise.allSettled(listeners.map(plugin => invoke(project, plugin.id, 'event', name, '', [], runId)))
    return results.filter(result => result.status === 'rejected').map(result => result.reason.message).join(' ')
  } catch (error) {
    return error.message
  }
}

export async function startupContext(project, steps, sources) {
  const contributions = await Promise.all(sources.map(async plugin => {
    const selected = steps.filter(step => plugin.assignments || step.plugins?.[plugin.id]).map(step => ({
      id: step.id, title: step.title, fields: step.plugins?.[plugin.id] ?? {},
      instance: plugin.assignments ? step.instance : undefined
    }))
    const { text } = await invoke(project, plugin.id, 'context', '', '', selected)
    return text.trim() && { id: plugin.id, text: plugin.name + '\n' + text }
  }))
  return contributions.filter(Boolean)
}
