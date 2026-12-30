import { lstatSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { readText } from './files.js'
import { validKey } from './plugin-fields.js'
import { available } from './projects.js'
import { home, writeAtomic } from './state.js'

const file = 'plugin-sources.json'
const bundled = join(import.meta.dirname, 'catalog')
const local = join(home, 'catalog')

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
    if (path === bundled || path === local) throw new Error('This catalog is already included.')
    paths.add(path)
  } else if (typeof remove === 'string' && add === undefined) {
    paths.delete(remove)
  } else {
    throw new Error('Choose a folder to add or remove.')
  }
  writeAtomic(join(home, file), JSON.stringify([...paths], null, 2) + '\n')
  return pluginSources()
}

// Scan one level. A user folder may also contain unrelated directories.
export function catalogIndex() {
  const index = new Map()
  for (const root of new Set([bundled, local, ...folders()])) {
    for (const entry of entries(root) ?? []) {
      const id = entry.name
      if (!entry.isDirectory() || !validKey(id)) continue
      if (!lstatSync(join(root, id, 'plugin.json'), { throwIfNoEntry: false })) continue
      if (!index.has(id)) index.set(id, [])
      index.get(id).push({ root, source: root === bundled ? 'Bundled' : root })
    }
  }
  return index
}
