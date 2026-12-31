import { lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { registry, writeAtomic } from './state.js'

export function projects() {
  return JSON.parse(readFileSync(registry, 'utf8'))
}

export function available(root) {
  try {
    return realpathSync(root) === root && statSync(root).isDirectory()
  } catch {
    return false
  }
}

export function listProjects() {
  return projects().map(project => ({
    ...project, name: basename(project.root) || project.root, available: available(project.root)
  }))
}

export function reconnect(path, id, confirm, clearApprovals) {
  const entries = projects()
  const project = entries.find(item => item.id === id)
  if (!project) throw new Error('Project not found.')
  const root = realpathSync(path)
  if (entries.some(item => item.root === root)) throw new Error('This folder is already registered.')
  if (available(project.root)) throw new Error('The previous project folder still exists.')
  if (!lstatSync(join(root, '.vibe'), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Choose a project folder containing .vibe.')
  }
  const previous = project.root
  if (confirm === true) {
    clearApprovals(id)
    project.root = root
    writeAtomic(registry, JSON.stringify(entries, null, 2) + '\n')
  }
  return { previous, root }
}

export function register(path) {
  const root = realpathSync(path)
  const folder = join(root, '.vibe')
  if (!lstatSync(folder, { throwIfNoEntry: false })) mkdirSync(folder)
  if (!lstatSync(folder).isDirectory()) throw new Error('.vibe must be a directory in this project.')
  const entries = projects()
  const existing = entries.find(project => project.root === root)
  if (existing) return existing
  const project = { id: crypto.randomUUID(), root }
  entries.push(project)
  writeAtomic(registry, JSON.stringify(entries, null, 2) + '\n')
  return project
}
