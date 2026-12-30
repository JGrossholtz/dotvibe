import { lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedPath, readText } from './files.js'
import { textFields, validKey } from './plugin-fields.js'
import { catalogIndex } from './plugin-sources.js'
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

function manifest(text, id) {
  const { name, version, description = '', settings = {}, stepFields = {}, view = '',
    actions = {}, commands = {}, events = [], context = false } = JSON.parse(text)
  if (![name, version, description, view].every(item => typeof item === 'string') ||
      !name.trim() || !version.trim() || ![settings, stepFields, actions, commands].every(textFields) ||
      !Array.isArray(events) || !events.every(event => ['agent.saved', 'workflow.saved'].includes(event)) ||
      typeof context !== 'boolean') throw pluginError('Invalid plugin manifest for ' + id + '.')
  return { id, name, version, description, fields: settings, stepFields, view, actions, commands, events, context }
}

function snapshot(id) {
  if (!validKey(id)) throw pluginError('Invalid plugin ID.')
  const path = 'plugins/' + id + '/'
  const text = readText(home, path + 'plugin.json')
  if (text === null) {
    if (!available(join(home, 'plugins', id))) return null
    throw pluginError('Missing installed manifest for ' + id + '.')
  }
  if (!checkedPath(home, path + 'index.cjs')) throw pluginError('Missing installed handler for ' + id + '.')
  const source = readText(home, path + 'source.txt') ?? 'Installed copy'
  return { ...manifest(text, id), source, installed: true }
}

function lookup(id, catalog) {
  const installed = snapshot(id)
  if (installed) return installed
  const candidates = (catalog ?? catalogIndex()).get(id)
  if (!candidates) throw pluginError('Plugin ' + id + ' is unavailable.', 404)
  const offers = candidates.map(({ root, source }) => ({
    ...manifest(readText(root, id + '/plugin.json'), id), source
  }))
  if (offers.length === 1) return { ...offers[0], installed: false }
  return { id, name: id, installed: false, offers }
}

function decisions() {
  return JSON.parse(readText(home, approvals) ?? '{}')
}

function saveDecisions(data) {
  writeAtomic(join(home, approvals), JSON.stringify(data, null, 2) + '\n')
}

export function setInstallation(id, installed, source) {
  if (typeof installed !== 'boolean') throw pluginError('Choose whether to install the plugin.')
  if (!validKey(id)) throw pluginError('Invalid plugin ID.')
  const folder = join(home, 'plugins', id)
  if (installed) {
    const current = snapshot(id)
    if (current) {
      if (source !== undefined && current.source !== source) throw pluginError('Installed source changed. Refresh first.', 409)
      return
    }
    // Resolve only against registered folders. Never treat a request as a path.
    const candidates = catalogIndex().get(id) ?? []
    if (!candidates.length && source === undefined) throw pluginError('Plugin ' + id + ' is unavailable.', 404)
    const choice = source === undefined && candidates.length === 1 ? candidates[0]
      : candidates.find(item => item.source === source)
    if (!choice) throw pluginError('Choose an available source for ' + id + '.', 409)
    const metadata = readText(choice.root, id + '/plugin.json')
    manifest(metadata, id)
    const handler = readText(choice.root, id + '/index.cjs')
    if (!handler?.trim()) throw pluginError('Missing handler for ' + id + '.')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    // Publish the manifest last. Discovery never runs package code.
    writeAtomic(join(folder, 'index.cjs'), handler)
    writeAtomic(join(folder, 'source.txt'), choice.source)
    writeAtomic(join(folder, 'plugin.json'), metadata)
  } else {
    // Let Home remove a damaged installation without loading it.
    if (!available(folder)) return
    const grants = decisions()
    for (const project of Object.values(grants)) delete project[id]
    saveDecisions(grants)
    for (const file of ['plugin.json', 'index.cjs', 'source.txt']) {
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
  const catalog = catalogIndex()
  const ids = new Set([...catalog.keys(), ...installed])
  if (project) {
    const folder = join(project.root, '.vibe/plugins')
    for (const id of directoryIds(folder)) {
      if (lstatSync(join(folder, id, 'settings.json'), { throwIfNoEntry: false })?.isFile()) ids.add(id)
    }
  }
  const grants = project && decisions()
  return [...ids].sort().map(id => {
    try {
      const info = lookup(id, catalog)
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
  const path = join(project.root, pluginFile(id, 'settings.json'))
  if (typeof change?.enabled === 'boolean') {
    const grants = decisions()
    if (change.enabled) {
      const settings = settingsFor(project, id)
      setInstallation(id, true, change.source)
      if (settings === null) {
        mkdirSync(dirname(path), { recursive: true })
        writeAtomic(path, '{}\n', { exclusive: true })
      }
    } else lookup(id)
    grants[project.id] ??= {}
    grants[project.id][id] = change.enabled ? crypto.randomUUID() : false
    saveDecisions(grants)
    return
  }
  const info = activePlugin(project, id)
  const { settings } = info
  if (!textFields(change?.settings) ||
      Object.keys(change.settings).some(key => !Object.hasOwn(info.fields, key))) {
    throw pluginError('Invalid plugin settings.')
  }
  const text = JSON.stringify({ ...settings, ...change.settings }, null, 2) + '\n'
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw pluginError('Plugin settings exceed 2 MB.')
  writeAtomic(path, text)
}
