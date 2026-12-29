import { lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { available } from './projects.js'
import { writeAtomic } from './state.js'

export const files = { agent: '.vibe/agents/project/AGENT.md' }

// Only walk server-defined paths. Check every existing component before use.
function read(root, relative) {
  if (!available(root)) throw new Error('Project folder unavailable.')
  let path = root
  const parts = relative.split('/')
  for (const [index, part] of parts.entries()) {
    path = join(path, part)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) return null
    if (stat.isSymbolicLink()) throw new Error(`Cannot follow a symbolic link in ${relative}.`)
    if (index < parts.length - 1) {
      if (!stat.isDirectory()) throw new Error(`Invalid folder for ${relative}.`)
    } else if (!stat.isFile() || stat.size > 2 * 1024 * 1024) {
      throw new Error(`${relative} must be a regular file up to 2 MB.`)
    }
  }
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
  const text = read(root, files[key])
  return { value: text ?? '', revision: revision(text) }
}

export function save(root, key, { value, revision: expected }) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Instructions are required.')
  if (load(root, key).revision !== expected) {
    throw Object.assign(new Error(`${files[key]} changed on disk. Reload before saving.`), { status: 409 })
  }
  const path = join(root, files[key])
  mkdirSync(dirname(path), { recursive: true })
  writeAtomic(path, value)
  return { value, revision: revision(value) }
}
