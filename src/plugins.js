import { lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedFile, readText } from './files.js'
import { textFields, validKey } from './plugin-fields.js'
import { available } from './projects.js'
import { home, writeAtomic } from './state.js'

const approvals = 'plugin-approvals.json'

export function pluginError(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function directoryIds(folder) {
  if (!available(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && validKey(entry.name)).map(entry => entry.name)
}

// Both files must come from the same package, even for a local override.
function catalogRoot(id) {
  const local = lstatSync(join(home, 'catalog', id), { throwIfNoEntry: false })
  return local ? home : import.meta.dirname
}

function manifest(folder, id, root = home) {
  const text = readText(root, folder + '/' + id + '/plugin.json')
  if (text === null) return null
  const { name, version, description = '', settings = {}, stepFields = {}, view = '',
    actions = {}, commands = {}, events = [], context = false } = JSON.parse(text)
  if (![name, version, description, view].every(item => typeof item === 'string') ||
      !name.trim() || !version.trim() || ![settings, stepFields, actions, commands].every(textFields) ||
      !Array.isArray(events) || !events.every(event => ['agent.saved', 'workflow.saved'].includes(event)) ||
      typeof context !== 'boolean') throw pluginError('Invalid plugin manifest for ' + id + '.')
  return { id, name, version, description, fields: settings, stepFields, view, actions, commands, events, context }
}

function lookup(id) {
  if (!validKey(id)) throw pluginError('Invalid plugin ID.')
  const installed = manifest('plugins', id)
  if (installed && !checkedFile(home, 'plugins/' + id + '/index.cjs')) {
    throw pluginError('Missing installed handler for ' + id + '.')
  }
  if (!installed && available(join(home, 'plugins', id))) {
    throw pluginError('Missing installed manifest for ' + id + '.')
  }
  const info = installed || manifest('catalog', id, catalogRoot(id))
  if (!info) throw pluginError('Plugin ' + id + ' is unavailable.', 404)
  return { ...info, installed: !!installed }
}

function decisions() {
  return JSON.parse(readText(home, approvals) ?? '{}')
}

function saveDecisions(data) {
  writeAtomic(join(home, approvals), JSON.stringify(data, null, 2) + '\n')
}

export function setInstallation(id, installed) {
  if (typeof installed !== 'boolean') throw pluginError('Choose whether to install the plugin.')
  if (!validKey(id)) throw pluginError('Invalid plugin ID.')
  const folder = join(home, 'plugins', id)
  if (installed) {
    if (lookup(id).installed) return
    const root = catalogRoot(id)
    const source = readText(root, 'catalog/' + id + '/index.cjs')
    if (!source?.trim()) throw pluginError('Missing handler for ' + id + '.')
    const metadata = readText(root, 'catalog/' + id + '/plugin.json')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    // Publish the manifest last. Discovery never runs package code.
    writeAtomic(join(folder, 'index.cjs'), source)
    writeAtomic(join(folder, 'plugin.json'), metadata)
  } else {
    // Let Home remove a damaged installation without loading it.
    if (!available(folder)) return
    const grants = decisions()
    for (const project of Object.values(grants)) delete project[id]
    saveDecisions(grants)
    for (const file of ['plugin.json', 'index.cjs']) {
      const path = join(folder, file)
      if (lstatSync(path, { throwIfNoEntry: false })) unlinkSync(path)
    }
    if (!readdirSync(folder).length) rmdirSync(folder)
  }
}

export function pluginFile(id, file) {
  if (!validKey(id)) throw pluginError('Invalid plugin ID.')
  return '.vibe/plugins/' + id + '/' + file
}

function settingsFor(project, id) {
  const raw = readText(project.root, pluginFile(id, 'settings.json'))
  if (raw === null) return null
  const settings = JSON.parse(raw)
  if (!textFields(settings)) throw pluginError('Invalid settings for ' + id + '.')
  return settings
}

function projectInfo(project, info, grants) {
  const settings = settingsFor(project, info.id)
  const decision = grants[project.id]?.[info.id]
  return {
    ...info, settings: settings ?? {},
    enabled: info.installed && typeof decision === 'string' && settings !== null,
    pending: decision === undefined && settings !== null
  }
}

export function listPlugins(project) {
  const installed = directoryIds(join(home, 'plugins'))
  const ids = new Set([
    ...directoryIds(join(import.meta.dirname, 'catalog')),
    ...directoryIds(join(home, 'catalog')), ...installed
  ])
  if (project) {
    const folder = join(project.root, '.vibe/plugins')
    for (const id of directoryIds(folder)) {
      if (lstatSync(join(folder, id, 'settings.json'), { throwIfNoEntry: false })?.isFile()) ids.add(id)
    }
  }
  const grants = project && decisions()
  return [...ids].sort().map(id => {
    try {
      const info = lookup(id)
      return project ? projectInfo(project, info, grants) : info
    } catch (error) {
      // A broken package should not prevent editing a project or using other plugins.
      return { id, name: id, error: error.message, enabled: false, installed: installed.includes(id) }
    }
  })
}

export function activePlugin(project, id) {
  const grants = decisions()
  const info = projectInfo(project, lookup(id), grants)
  if (!info.enabled) throw pluginError(info.name + ' is disabled in this project.', 403)
  return { ...info, approval: grants[project.id][id] }
}

export function configurePlugin(project, id, change) {
  const info = lookup(id)
  const path = join(project.root, pluginFile(id, 'settings.json'))
  if (typeof change?.enabled === 'boolean') {
    const grants = decisions()
    if (change.enabled) {
      const settings = settingsFor(project, id)
      setInstallation(id, true)
      if (settings === null) {
        mkdirSync(dirname(path), { recursive: true })
        writeAtomic(path, '{}\n', { exclusive: true })
      }
    }
    grants[project.id] ??= {}
    grants[project.id][id] = change.enabled ? crypto.randomUUID() : false
    saveDecisions(grants)
    return
  }
  const { settings } = activePlugin(project, id)
  if (!textFields(change?.settings) ||
      Object.keys(change.settings).some(key => !Object.hasOwn(info.fields, key))) {
    throw pluginError('Invalid plugin settings.')
  }
  const text = JSON.stringify({ ...settings, ...change.settings }, null, 2) + '\n'
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw pluginError('Plugin settings exceed 2 MB.')
  writeAtomic(path, text)
}
