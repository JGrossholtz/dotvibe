import { lstatSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { readText } from './files.js'
import { textFields, validKey } from './plugin-fields.js'
import { available } from './projects.js'
import { resumeLinks } from './session-links.js'
import { home, writeAtomic } from './state.js'

const file = 'plugin-sources.json'
const bundled = join(import.meta.dirname, 'catalog')
const packages = join(import.meta.dirname, '..', 'plugins')
const local = join(home, 'catalog')
const eventsAllowed = new Set(['agent.saved', 'workflow.saved', 'run.started', 'run.advanced',
  'run.paused', 'run.resumed', 'run.completed'])

function folders() {
  const paths = JSON.parse(readText(home, file) ?? '[]')
  if (!Array.isArray(paths) || !paths.every(path => typeof path === 'string' && isAbsolute(path))) {
    throw new Error('Invalid plugin-sources.json.')
  }
  return new Set(paths)
}

function entries(path) {
  if (!available(path)) return null
  try {
    return readdirSync(path, { withFileTypes: true })
  } catch {
    return null
  }
}

export function pluginSources() {
  return [...folders()].map(path => entries(path) ? { path } : { path, error: 'Folder unavailable.' })
}

export function editSources(change) {
  const { add, remove } = change ?? {}
  const paths = folders()
  if (typeof add === 'string' && remove === undefined) {
    const input = add.startsWith('~/') ? join(homedir(), add.slice(2)) : add
    if (!isAbsolute(input)) throw new Error('Enter an absolute local folder path or a path starting with ~/.')
    const path = resolve(input)
    if (!entries(path)) throw new Error('Folder unavailable. Check the path and access to it.')
    if ([bundled, packages, local].includes(path)) throw new Error('This catalog is already included.')
    paths.add(path)
  } else if (typeof remove === 'string' && add === undefined) {
    paths.delete(remove)
  } else {
    throw new Error('Choose a folder to add or remove.')
  }
  writeAtomic(join(home, file), JSON.stringify([...paths], null, 2) + '\n')
  return pluginSources()
}

// Resolve only against registered folders. Never treat a request as a path.
export function chooseSource(candidates, source) {
  if (source === undefined) return candidates.length === 1 ? candidates[0] : undefined
  return candidates.find(item => item.source === source)
}

function validModels(models) {
  return models && typeof models === 'object' && !Array.isArray(models) &&
    Object.entries(models).every(([id, model]) => validKey(id) &&
      typeof model?.name === 'string' && model.name.trim() &&
      (model.cliModel === undefined || (typeof model.cliModel === 'string' &&
        /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model.cliModel))) &&
      textFields(model.reasoningEfforts) && Object.values(model.reasoningEfforts).every(level => level.trim()))
}

export function validIcon(path) {
  return typeof path === 'string' && path.length <= 2048 && /^[Mm][MmZzLlHhVvCcSsQqTtAa0-9., +\-]+$/.test(path)
}

export function validTextColor(value) {
  return value === undefined || (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
}

function validContributions(items, fields) {
  const template = text => typeof text === 'string' && text.trim() && text.length <= 4096 &&
    text.indexOf('{value}') === text.lastIndexOf('{value}')
  return items && typeof items === 'object' && !Array.isArray(items) &&
    Object.entries(items).every(([key, item]) => Object.hasOwn(fields, key) &&
      (item?.badge || item?.prompt) && (item.badge === undefined || template(item.badge)) &&
      (item.prompt === undefined || template(item.prompt)) && (item.icon === undefined || validIcon(item.icon)) &&
      (item.placement === undefined || item.placement === 'card' ||
        (item.placement === 'above' && item.icon && item.badge)) &&
      validTextColor(item.textColor))
}

function validPage(tab, view, assignments) {
  if (tab === undefined) return assignments === undefined
  if (typeof tab?.title !== 'string' || !tab.title.trim() || !validIcon(tab.icon)) return false
  if (assignments === undefined) return !!view.trim()
  if (!validIcon(assignments?.icon) || !validTextColor(assignments.textColor) ||
      !validTextColor(assignments.supervisorTextColor)) return false
  return ['heading', 'create', 'save', 'saved', 'label', 'title',
    'newInstance', 'instanceName', 'add', 'description'].every(key =>
    typeof assignments[key] === 'string' && assignments[key].trim())
}

function validResumeCommand(words) {
  return Array.isArray(words) && words.length > 0 && words.length <= 16 &&
    words.every(word => typeof word === 'string' && /^[a-zA-Z0-9._-]{1,128}$/.test(word)) &&
    /^[a-zA-Z0-9]/.test(words[0])
}

function validConfiguration(fields) {
  return fields && typeof fields === 'object' && !Array.isArray(fields) &&
    Object.entries(fields).every(([key, field]) => validKey(key) &&
      ['text', 'url'].includes(field?.type) && typeof field.label === 'string' && field.label.trim() &&
      (field.description === undefined || typeof field.description === 'string'))
}

export function parseManifest(text, id) {
  const { name, version, description = '', settings = {}, stepFields = {}, view = '',
    actions = {}, commands = {}, events = [], context = false, models = {}, assignments,
    projectTab, alias, stepContributions = {}, runData = false, notifications = false,
    currentStep = false, stepHistory = false, launcher, resumeCommand, resumeLink, configuration = {} } = JSON.parse(text) ?? {}
  if (![name, version, description, view].every(item => typeof item === 'string') ||
      !name.trim() || !version.trim() || ![settings, stepFields, actions, commands].every(textFields) ||
      (alias !== undefined && !validKey(alias)) ||
      !validContributions(stepContributions, stepFields) || typeof notifications !== 'boolean' ||
      typeof currentStep !== 'boolean' || typeof stepHistory !== 'boolean' || !validConfiguration(configuration) ||
      (launcher !== undefined && launcher !== 'codex-cli') ||
      (resumeCommand !== undefined && !validResumeCommand(resumeCommand)) ||
      (resumeLink !== undefined && (!resumeCommand || !resumeLinks.has(resumeLink))) ||
      typeof runData !== 'boolean' || !Array.isArray(events) || !events.every(event => eventsAllowed.has(event)) ||
      !validPage(projectTab, view, assignments) || !validModels(models) || typeof context !== 'boolean') {
    throw new Error('Invalid plugin manifest for ' + id + '.')
  }
  return { id, alias, name, version, description, fields: settings, stepFields, view, actions, commands,
    events, context, models, projectTab, assignments, stepContributions, runData, notifications, currentStep, stepHistory,
    launcher, resumeCommand, resumeLink, configuration }
}

// Scan one level. A user folder may also contain unrelated directories.
export function catalogIndex() {
  const index = new Map()
  for (const root of new Set([bundled, packages, local, ...folders()])) {
    for (const entry of entries(root) ?? []) {
      const id = entry.name
      if (!entry.isDirectory() || !validKey(id)) continue
      try {
        if (!lstatSync(join(root, id, 'plugin.json'), { throwIfNoEntry: false })) continue
      } catch {
        // An unreadable child cannot prevent discovery of its siblings.
        continue
      }
      if (!index.has(id)) index.set(id, [])
      index.get(id).push({ root, source: root === bundled || root === packages ? 'Bundled' : root })
    }
  }
  return index
}
