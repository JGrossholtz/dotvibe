import { existsSync, lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { checkedPath, readText, revision } from './files.js'
import { textFields, validKey } from './plugin-fields.js'
import { catalogIndex, chooseSource, parseManifest } from './plugin-sources.js'
import { available, projects } from './projects.js'
import { runList } from './run-store.js'
import { history, home, writeAtomic } from './state.js'

const approvals = 'plugin-approvals.json'

export function pluginError(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function directoryIds(folder) {
  if (!available(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && validKey(entry.name)).map(entry => entry.name)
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
  return { ...parseManifest(text, id), source, manifestRevision: revision(text), installed: true }
}

function lookup(id, catalog) {
  const installed = snapshot(id)
  if (installed) return installed
  const candidates = (catalog ?? catalogIndex()).get(id)
  if (!candidates) throw pluginError('Plugin ' + id + ' is unavailable.', 404)
  const offers = candidates.map(({ root, source }) => {
    try {
      return { ...parseManifest(readText(root, id + '/plugin.json'), id), source }
    } catch (error) {
      return { id, name: id, error: error.message, source }
    }
  })
  if (offers.length === 1) return { ...offers[0], installed: false }
  return { id, name: id, installed: false, offers }
}

function decisions() {
  return JSON.parse(readText(home, approvals) ?? '{}')
}

function saveDecisions(data) {
  writeAtomic(join(home, approvals), JSON.stringify(data, null, 2) + '\n')
}

export function clearApprovals(projectId) {
  const grants = decisions()
  delete grants[projectId]
  saveDecisions(grants)
}

function checkRunning(id, project) {
  if (!existsSync(history)) return
  for (const owner of project ? [project] : projects()) {
    const active = runList(owner, { skipDamaged: true }).find(run => run.status === 'running' &&
      (run.pluginIds ?? [run.assignmentPlugin]).includes(id))
    if (active) {
      throw pluginError(`Pause run #${active.number} in ${basename(owner.root)} before changing ${id}.`, 409)
    }
  }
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
    const candidates = catalogIndex().get(id) ?? []
    if (!candidates.length && source === undefined) throw pluginError('Plugin ' + id + ' is unavailable.', 404)
    const choice = chooseSource(candidates, source)
    if (!choice) throw pluginError('Choose an available source for ' + id + '.', 409)
    const metadata = readText(choice.root, id + '/plugin.json')
    parseManifest(metadata, id)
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
    checkRunning(id)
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

// Reinstalling a package restores its values only for the same catalog source.
function userConfiguration(info) {
  const file = 'plugin-configuration/' + info.id + '.json'
  const saved = JSON.parse(readText(home, file) ?? '{}')
  if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !Object.values(saved).every(textFields)) {
    throw pluginError('Invalid plugin configuration.')
  }
  const entries = Object.entries(saved[info.source] ?? {})
  const values = Object.fromEntries(entries.filter(([key]) => Object.hasOwn(info.configuration, key)))
  try {
    validateConfiguration(info.configuration, values)
  } catch (error) {
    return { file, saved, values, problem: error.message }
  }
  return { file, saved, values }
}

function validateConfiguration(fields, values) {
  if (!textFields(values)) throw pluginError('Expected text values for plugin configuration.')
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(fields, key)) throw pluginError('Unknown configuration field.')
    const field = fields[key]
    if (/[\r\n]/.test(value)) throw pluginError(field.label + ' must be a single line.')
    if (field.type === 'url' && value) {
      const url = URL.canParse(value) ? new URL(value) : null
      if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw pluginError('Enter an HTTP or HTTPS URL without credentials for ' + field.label + '.')
      }
    }
  }
}

export function pluginConfiguration(id, change) {
  const info = snapshot(id)
  if (!info || !Object.keys(info.configuration).length) throw pluginError('No configuration available.', 404)
  const fields = info.configuration
  const { file, saved, values, problem } = userConfiguration(info)
  const version = data => revision(JSON.stringify([info.source, info.version, fields, data]))
  if (change !== undefined) {
    checkRunning(id)
    if (change?.revision !== version(values)) throw pluginError('Configuration changed. Reload before saving.', 409)
    validateConfiguration(fields, change.values)
    saved[info.source] = change.values
    const text = JSON.stringify(saved, null, 2) + '\n'
    if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw pluginError('Plugin configuration exceeds 2 MB.')
    const path = join(home, file)
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    writeAtomic(path, text)
  }
  const current = change?.values ?? values
  return { name: info.name, fields, values: current, revision: version(current), problem: change ? undefined : problem }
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
      if (!project && info.installed && Object.keys(info.configuration).length) {
        info.configurationProblem = userConfiguration(info).problem
      }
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
  const config = Object.keys(info.configuration).length ? userConfiguration(info) : undefined
  if (config?.problem) throw pluginError('Update ' + info.name + ' in Home → Configuration. ' + config.problem)
  return { ...info, approval: grants[project.id][id], userConfiguration: config?.values }
}

export function configurePlugin(project, id, change) {
  const path = join(project.root, pluginFile(id, 'settings.json'))
  if (change?.decline === true) {
    const grants = decisions()
    if (grants[project.id]?.[id] !== undefined || settingsFor(project, id) === null) {
      throw pluginError('This activation request is no longer pending.', 409)
    }
    grants[project.id] ??= {}
    grants[project.id][id] = false
    saveDecisions(grants)
    return
  }
  if (typeof change?.enabled === 'boolean') {
    const grants = decisions()
    const approved = typeof grants[project.id]?.[id] === 'string'
    if (approved) checkRunning(id, project)
    if (change.enabled) {
      const settings = settingsFor(project, id)
      const current = listPlugins(project).find(item => item.id !== id && item.enabled && item.assignments)
      if (current) {
        const info = lookup(id)
        const offer = info.offers ? chooseSource(info.offers, change.source) : info
        if (offer?.assignments) throw pluginError('Disable ' + current.name + ' before changing assignment editors.', 409)
      }
      setInstallation(id, true, change.source)
      if (settings === null) {
        mkdirSync(dirname(path), { recursive: true })
        writeAtomic(path, '{}\n', { exclusive: true })
      }
    } else {
      lookup(id)
      if (approved) {
        const settings = checkedPath(project.root, pluginFile(id, 'settings.json'))
        if (settings) unlinkSync(settings)
      }
    }
    grants[project.id] ??= {}
    grants[project.id][id] = change.enabled ? crypto.randomUUID() : false
    saveDecisions(grants)
    return
  }
  const info = activePlugin(project, id)
  checkRunning(id, project)
  const { settings } = info
  if (!textFields(change?.settings) ||
      Object.keys(change.settings).some(key => !Object.hasOwn(info.fields, key))) {
    throw pluginError('Invalid plugin settings.')
  }
  const text = JSON.stringify({ ...settings, ...change.settings }, null, 2) + '\n'
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw pluginError('Plugin settings exceed 2 MB.')
  writeAtomic(path, text)
}
