import { mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedPath, readText, revision, save } from './files.js'
import { assignmentOwner, textFields, validKey } from './plugin-fields.js'
import { assignmentRequest } from './plugin-runtime.js'
import { activePlugin, listPlugins, pluginError, pluginFile } from './plugins.js'
import { writeAtomic } from './state.js'

const settings = plugin => pluginFile(plugin, 'agents.json')
const file = id => '.vibe/agents/' + id + '/AGENT.md'

export function requireEditor(project, instance) {
  const id = instance.plugin ?? assignmentOwner(instance, listPlugins(project))
  if (!id) throw pluginError('Enable the assignment plugin first.', 403)
  if (!activePlugin(project, id).assignments) {
    throw pluginError('Install a compatible version of ' + id + ' with assignment support in Home.', 403)
  }
  return id
}

// Read labels only from the active editor. Preserve stable IDs if a setting needs repair.
export function agentNames(project, graph) {
  const names = {}
  const plugins = listPlugins(project)
  const sources = new Map()
  for (const instance of Object.values(graph.instances)) {
    const id = assignmentOwner(instance, plugins)
    if (!plugins.some(plugin => plugin.id === id && plugin.enabled && plugin.assignments)) continue
    try {
      if (!sources.has(id)) sources.set(id, JSON.parse(readText(project.root, settings(id)) ?? '{}'))
      const name = sources.get(id)?.[instance.agent]?.name
      if (typeof name === 'string') names[instance.agent] = name
    } catch {
      sources.set(id, null)
    }
  }
  return names
}

export function profile(root, id, metadata) {
  const text = readText(root, file(id))
  const { name = id === 'project' ? 'Supervisor' : id, ...values } = metadata ?? {}
  const startManually = id === 'project' && values['start-manually'] === 'true'
  if (id === 'project') delete values['start-manually']
  return {
    id, name, values, startManually, instructions: text ?? '', fileRevision: revision(text),
    revision: !metadata && text === null ? null : revision(JSON.stringify([metadata, text]))
  }
}

function inputs(project, plugin) {
  const { assignments, stepFields, settings: projectSettings, userConfiguration } = activePlugin(project, plugin)
  if (!assignments) throw pluginError('No assignment editor.', 404)
  const { root } = project
  const data = JSON.parse(readText(root, settings(plugin)) ?? '{}')
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.entries(data).some(([id, item]) => !validKey(id) || !textFields(item) || !item.name?.trim())) {
    throw pluginError('Invalid profile settings.')
  }
  const profiles = { project: { name: 'Supervisor' }, ...data }
  const dir = checkedPath(root, '.vibe/agents', { directory: true })
  for (const entry of dir ? readdirSync(dir, { withFileTypes: true }) : []) {
    if (entry.isDirectory() && validKey(entry.name)) profiles[entry.name] ??= { name: entry.name }
  }
  const providers = listPlugins(project).filter(p => p.enabled && Object.keys(p.models).length)
    .map(({ id, name, models }) => ({ id, name, models }))
  return { data, profiles, providers, stepFields, projectSettings, userConfiguration }
}

function options(items) {
  return Array.isArray(items) && items.every(item => typeof item?.value === 'string' &&
    typeof item.label === 'string' && (item.group === undefined || typeof item.group === 'string'))
}

function validFields(fields, stepFields) {
  if (!Array.isArray(fields)) return false
  const keys = new Set(['name'])
  const parents = new Set()
  for (const field of fields) {
    if (typeof field?.label !== 'string' || !field.label.trim()) return false
    for (const key of field.groupKey === undefined ? [field.key] : [field.key, field.groupKey]) {
      if (!validKey(key) || keys.has(key)) return false
      keys.add(key)
    }
    if (field.stepOverride !== undefined && typeof field.stepOverride !== 'boolean') return false
    if (field.stepOverride && (field.groupKey !== undefined || Object.hasOwn(stepFields, field.key))) return false
    if (field.dependsOn === undefined) {
      if (!options(field.options)) return false
      if (!field.stepOverride) parents.add(field.key)
    } else if (!parents.has(field.dependsOn) || !field.options || typeof field.options !== 'object' ||
        Array.isArray(field.options) || !Object.values(field.options).every(options)) return false
  }
  return true
}

export async function profileEditor(project, plugin) {
  const { data, profiles, providers, stepFields } = inputs(project, plugin)
  const { fields } = await assignmentRequest(project, plugin, 'editor', { profiles, providers })
  if (!validFields(fields, stepFields)) throw pluginError('Invalid editor fields.')
  return { fields, profiles: Object.keys(profiles).map(id => profile(project.root, id, data[id])) }
}

export async function saveProfile(project, plugin, id, change) {
  if (!validKey(id)) throw pluginError('Invalid agent ID.')
  const { root } = project
  const before = inputs(project, plugin)
  const { data, profiles, providers } = before
  const previous = profile(root, id, data[id])
  const conflict = () => pluginError(file(id) + ' or its settings changed on disk. Reload before saving.', 409)
  if (previous.revision !== change.revision) throw conflict()
  const name = typeof change.name === 'string' && change.name.trim()
  const text = change.instructions
  const values = change.values ?? {}
  if (!name || typeof text !== 'string' || !text.trim()) throw pluginError('Name and instructions are required.')
  if (!textFields(values)) throw pluginError('Invalid profile fields.')
  const { metadata } = await assignmentRequest(project, plugin, 'profile', { id, name, values, profiles, providers })
  if (!textFields(metadata) || Object.hasOwn(metadata, 'name')) throw pluginError('Invalid profile metadata.')
  // No await between the final comparison and either protected write.
  if (JSON.stringify(inputs(project, plugin)) !== JSON.stringify(before) ||
      profile(root, id, data[id]).revision !== previous.revision) throw conflict()
  data[id] = { name, ...metadata }
  if (id === 'project') {
    const manual = change.startManually ?? previous.startManually
    if (typeof manual !== 'boolean') throw pluginError('Invalid start preference.')
    if (manual) data[id]['start-manually'] = 'true'
    else delete data[id]['start-manually']
  }
  const json = JSON.stringify(data, null, 2) + '\n'
  if ([json, text].some(value => Buffer.byteLength(value) > 2 * 1024 * 1024)) throw pluginError('File exceeds 2 MB.')
  if (previous.instructions !== text) {
    if (id === 'project') save(root, 'agent', { value: text, revision: previous.fileRevision })
    else {
      const path = join(root, file(id))
      mkdirSync(dirname(path), { recursive: true })
      writeAtomic(path, text, { exclusive: previous.fileRevision === null })
    }
  }
  writeAtomic(join(root, settings(plugin)), json)
  return profile(root, id, data[id])
}
