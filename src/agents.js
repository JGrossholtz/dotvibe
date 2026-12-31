import { mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedPath, readText, revision, save } from './files.js'
import { hasAgents, validKey } from './plugin-fields.js'
import { activePlugin, listPlugins, pluginError } from './plugins.js'
import { writeAtomic } from './state.js'

const settings = '.vibe/plugins/multi-agent/agents.json'
const file = id => '.vibe/agents/' + id + '/AGENT.md'

// Keep assignments readable if a project loses its plugin or a profile needs repair.
export function agentNames(root, graph) {
  const names = {}
  try {
    const data = JSON.parse(readText(root, settings) ?? '{}')
    for (const { agent } of Object.values(graph.instances)) {
      if (typeof data[agent]?.name === 'string') names[agent] = data[agent].name
    }
  } catch {
    // The agent editor reports the error. Workflow editing still works with stable IDs.
  }
  return names
}

export function requireAgents(project) {
  if (!hasAgents(activePlugin(project, 'multi-agent'))) {
    throw pluginError('Enable the bundled Multi-agent plugin first.', 403)
  }
}

function preferences({ provider, model, effort }) {
  if (!provider && !model && !effort) return {}
  if (!validKey(provider) || !validKey(model) || (effort && !validKey(effort))) {
    throw new Error('Choose a valid model and reasoning effort.')
  }
  return { provider, model, ...(effort ? { effort } : {}) }
}

function profiles(project) {
  requireAgents(project)
  const data = JSON.parse(readText(project.root, settings) ?? '{}')
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid agent settings.')
  for (const [id, profile] of Object.entries(data)) {
    if (!validKey(id) || typeof profile?.name !== 'string' || !profile.name.trim()) {
      throw new Error('Invalid agent profile.')
    }
    preferences(profile)
  }
  return data
}

function profile(root, id, metadata) {
  const text = readText(root, file(id))
  const name = id === 'project' ? 'Supervisor' : id
  return {
    id, name: metadata?.name ?? name, ...preferences(metadata ?? {}),
    instructions: text ?? '', fileRevision: revision(text),
    revision: !metadata && text === null ? null : revision(JSON.stringify([metadata, text]))
  }
}

function agentIds(root, data) {
  const dir = checkedPath(root, '.vibe/agents', { directory: true })
  const ids = new Set(['project', ...Object.keys(data)])
  for (const entry of dir ? readdirSync(dir, { withFileTypes: true }) : []) {
    if (entry.isDirectory() && validKey(entry.name)) ids.add(entry.name)
  }
  return ids
}

export function listAgents(project) {
  const data = profiles(project)
  return [...agentIds(project.root, data)].map(id => profile(project.root, id, data[id]))
}

export function saveAgent(project, id, change) {
  const { root } = project
  const data = profiles(project)
  if (!validKey(id)) throw new Error('Invalid agent ID.')
  const previous = profile(root, id, data[id])
  if (previous.revision !== change.revision) {
    throw pluginError(file(id) + ' or its settings changed on disk. Reload before saving.', 409)
  }
  const name = typeof change.name === 'string' && change.name.trim()
  const text = change.instructions
  if (!name || typeof text !== 'string' || !text.trim()) throw new Error('Name and instructions are required.')
  for (const other of agentIds(root, data)) {
    const label = data[other]?.name ?? (other === 'project' ? 'Supervisor' : other)
    if (other !== id && label.trim().toLowerCase() === name.toLowerCase()) {
      throw new Error('Agent names must be unique.')
    }
  }
  const choice = preferences(change)
  if (choice.model && JSON.stringify(choice) !== JSON.stringify(preferences(previous))) {
    const source = listPlugins(project).find(p => p.enabled && p.id === choice.provider)
    const model = source?.models[choice.model]
    if (!model || (choice.effort && !Object.hasOwn(model.reasoningEfforts, choice.effort))) {
      throw new Error('This model or reasoning effort is unavailable.')
    }
  }
  data[id] = { name, ...choice }
  const json = JSON.stringify(data, null, 2) + '\n'
  if ([json, text].some(value => Buffer.byteLength(value) > 2 * 1024 * 1024)) throw new Error('File exceeds 2 MB.')
  if (previous.instructions !== text) {
    if (id === 'project') save(root, 'agent', { value: text, revision: previous.fileRevision })
    else {
      const path = join(root, file(id))
      mkdirSync(dirname(path), { recursive: true })
      writeAtomic(path, text, { exclusive: previous.fileRevision === null })
    }
  }
  writeAtomic(join(root, settings), json)
  return profile(root, id, data[id])
}
