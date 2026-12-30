import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { requirements } from './plugin-fields.js'
import { readText } from './files.js'
import { applyPluginFiles } from './plugin-files.js'
import { activePlugin, listPlugins, pluginError, pluginFile } from './plugins.js'
import { home, writeAtomic } from './state.js'

const worker = fileURLToPath(new URL('./plugin-worker.cjs', import.meta.url))

function run(id, request) {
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
    child.stdin.end(JSON.stringify(request))
  })
}

export const operations = {
  view: info => info.view,
  action: (info, name) => Object.hasOwn(info.actions, name),
  command: (info, name) => Object.hasOwn(info.commands, name),
  event: (info, name) => info.events.includes(name),
  context: info => info.context
}

export async function invoke(project, id, type, name = '', input = '', steps = []) {
  const info = activePlugin(project, id)
  if (typeof name !== 'string' || !Object.hasOwn(operations, type) || !operations[type](info, name)) {
    throw pluginError('Unknown plugin ' + type + '.', 404)
  }
  if (typeof input !== 'string') throw pluginError('Plugin input must be text.')
  const file = pluginFile(id, 'state.json')
  const original = readText(project.root, file)
  const result = await run(id, {
    type, name, input, settings: info.settings, state: JSON.parse(original ?? '{}'), steps
  })
  // A concurrent disable or uninstall takes effect even while a handler is running.
  if (activePlugin(project, id).approval !== info.approval) {
    throw pluginError('Plugin approval changed. Retry the action.', 409)
  }
  if (result.state !== undefined || result.files !== undefined || result.directories !== undefined) {
    if (type === 'view' || type === 'context') throw pluginError('Read-only plugin operation.')
    if (readText(project.root, file) !== original) throw pluginError('Plugin data changed. Retry the action.', 409)
    applyPluginFiles(project.root, id, result)
    if (result.state !== undefined) writeAtomic(join(project.root, file), JSON.stringify(result.state) + '\n')
  }
  return { text: result.text ?? '' }
}

// Saves have already committed. A subscriber failure must not invite a second write.
export async function publishSave(project, key) {
  const name = key + '.saved'
  try {
    const listeners = listPlugins(project).filter(plugin => plugin.enabled && plugin.events.includes(name))
    const results = await Promise.allSettled(listeners.map(plugin => invoke(project, plugin.id, 'event', name)))
    return results.filter(result => result.status === 'rejected').map(result => result.reason.message).join(' ')
  } catch (error) {
    return error.message
  }
}

export async function startupContext(project, steps) {
  const plugins = listPlugins(project)
  const missing = requirements(steps, plugins)
  if (missing.length) {
    throw pluginError(missing.map(item => item.name + ' is ' + item.status + '.').join(' '), 409)
  }
  const sources = plugins.filter(plugin => plugin.enabled && plugin.context)
  const contributions = await Promise.all(sources.map(async plugin => {
    const selected = steps.filter(step => step.plugins?.[plugin.id]).map(step => ({
      id: step.id, title: step.title, fields: step.plugins[plugin.id]
    }))
    if (!selected.length && Object.keys(plugin.stepFields).length) return ''
    const { text } = await invoke(project, plugin.id, 'context', '', '', selected)
    return text.trim() && plugin.name + '\n' + text
  }))
  return contributions.filter(Boolean)
}
