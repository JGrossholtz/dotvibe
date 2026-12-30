import { lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { emptyGraph } from './graph.js'
import { parseWorkflow, serializeWorkflow } from './workflow.js'
import { available } from './projects.js'
import { writeAtomic } from './state.js'

export const files = { agent: '.vibe/agents/project/AGENT.md', workflow: '.vibe/skills.md' }

function checkSupervisor({ instances }) {
  if (Object.keys(instances).length !== 1 || instances.primary?.agent !== 'project') {
    throw new Error('This editor supports only the project supervisor.')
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

function revision(text) {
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

export function save(root, key, { value, revision: expected }) {
  let text = value
  if (key === 'workflow') {
    text = serializeWorkflow(value)
    checkSupervisor(value)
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

export function startupFiles(root) {
  const workflow = load(root, 'workflow')
  if (!workflow.value.steps.length) {
    throw new Error(`Save at least one step in ${files.workflow}.`)
  }
  const agent = load(root, 'agent')
  if (!agent.value.trim()) throw new Error(`Save instructions in ${files.agent}.`)
  return { files, steps: workflow.value.steps, revisions: { workflow: workflow.revision, agent: agent.revision } }
}
