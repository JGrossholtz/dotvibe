import { lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { emptyGraph, validateGraph } from './graph.js'
import { cleanupPlan, inactiveContributions, validKey, withoutUnavailable } from './plugin-fields.js'
import { parseWorkflow, serializeWorkflow } from './workflow.js'
import { available } from './projects.js'
import { writeAtomic } from './state.js'

export const files = { agent: '.vibe/agents/project/AGENT.md', workflow: '.vibe/skills.md' }

export function checkSupervisor({ instances }, inactive = []) {
  if (instances.primary?.agent !== 'project') throw new Error('The main session must belong to the supervisor.')
  const ignored = new Set(inactive.flatMap(item => item.sessions))
  const names = new Set()
  for (const [id, { agent, name = id === 'primary' ? 'Main' : '' }] of Object.entries(instances)) {
    if (!validKey(agent) || Object.hasOwn(Object.prototype, id) || typeof name !== 'string' || !name.trim()) {
      throw new Error('Each session needs a valid owner and name.')
    }
    if (ignored.has(id)) continue
    const key = agent + '/' + name.trim().toLowerCase()
    if (names.has(key)) throw new Error('Session names must be unique within an agent.')
    names.add(key)
  }
}

// Callers validate relative names. Check every existing component before use.
export function checkedPath(root, relative, { directory = false } = {}) {
  if (!available(root)) throw new Error('Project folder unavailable.')
  let path = root
  const parts = relative.split('/')
  for (const [index, part] of parts.entries()) {
    path = join(path, part)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) return null
    if (stat.isSymbolicLink()) throw new Error(`Cannot follow a symbolic link in ${relative}.`)
    if (directory || index < parts.length - 1) {
      if (!stat.isDirectory()) throw new Error(`Invalid folder for ${relative}.`)
    } else if (!stat.isFile() || stat.size > 2 * 1024 * 1024) {
      throw new Error(`${relative} must be a regular file up to 2 MB.`)
    }
  }
  return path
}

export function readText(root, relative) {
  const path = checkedPath(root, relative)
  if (!path) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
  } catch {
    throw new Error(`Cannot read ${relative} as UTF-8 text.`)
  }
}

export function revision(text) {
  return text === null ? null : createHash('sha256').update(text).digest('hex')
}

export function load(root, key) {
  const text = readText(root, files[key])
  let value = text ?? ''
  if (key === 'workflow') {
    value = text === null ? emptyGraph() : parseWorkflow(text)
    checkSupervisor(value)
  }
  return { value, revision: revision(text) }
}

export function save(root, key, { value, revision: expected, cleanup }, plugins) {
  let text = value
  if (key === 'workflow') {
    validateGraph(value)
    const inactive = plugins ? inactiveContributions(value, plugins) : []
    if (cleanup !== undefined && JSON.stringify(cleanup) !== JSON.stringify(cleanupPlan(inactive))) {
      throw Object.assign(new Error('Project plugins changed. Review the warnings before saving again.'), { status: 412 })
    }
    checkSupervisor(value, inactive)
    value = withoutUnavailable(value, inactive)
    text = serializeWorkflow(value)
  } else if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Instructions are required.')
  }
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw new Error('File exceeds 2 MB.')
  if (load(root, key).revision !== expected) {
    throw Object.assign(new Error(`${files[key]} changed on disk. Reload before saving.`), { status: 409 })
  }
  const path = join(root, files[key])
  mkdirSync(dirname(path), { recursive: true })
  writeAtomic(path, text)
  return { value, revision: revision(text) }
}
