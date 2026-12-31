import { mkdirSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { checkedPath } from './files.js'
import { pluginError } from './plugins.js'
import { writeAtomic } from './state.js'

function projectPath(id, path) {
  if (typeof path !== 'string' || path.split('/').some(part =>
    !part || /[\\:\x00-\x1f]|[. ]$/.test(part))) {
    throw pluginError('Invalid plugin file path.')
  }
  const [base, owner, file] = path.toLowerCase().split('/')
  if (base === '.vibe' || base === 'skills.md' ||
      (base === 'agents' && owner === 'project') ||
      (base === 'plugins' && owner === 'multi-agent' && file === 'agents.json') ||
      (base === 'plugins' && (owner !== id || file === 'settings.json' || file === 'state.json'))) {
    throw pluginError('Protected project path: ' + path)
  }
  return '.vibe/' + path
}

function checkPrevious(root, path, previous) {
  const existing = checkedPath(root, path)
  const matches = previous === undefined
    ? !existing
    : existing && readFileSync(existing).equals(Buffer.from(previous))
  if (!matches) throw pluginError(path + ' already exists or changed on disk. Check its contents.', 409)
}

// Validate the entire batch before making any change. An omitted previous
// value means create only, including when the existing file is empty.
export function applyPluginFiles(root, id, { directories = [], files = [] }) {
  if (!Array.isArray(directories) || !Array.isArray(files)) throw pluginError('Expected file and directory lists.')
  const folders = new Set(directories.map(path => projectPath(id, path)))
  const writes = new Map()
  for (const file of files) {
    if (typeof file?.text !== 'string' || (file.previous !== undefined && typeof file.previous !== 'string')) {
      throw pluginError('Plugin files require text content.')
    }
    const path = projectPath(id, file.path)
    if (writes.has(path) || path === '.vibe/agents' || path === '.vibe/plugins/' + id) {
      throw pluginError('Invalid plugin file path: ' + path)
    }
    checkPrevious(root, path, file.previous)
    folders.add(posix.dirname(path))
    writes.set(path, file)
  }
  for (const folder of folders) {
    checkedPath(root, folder, { directory: true })
    for (let path = folder; path !== '.vibe'; path = posix.dirname(path)) {
      if (writes.has(path)) throw pluginError('Conflicting file and directory paths.')
    }
  }

  for (const path of folders) mkdirSync(join(root, path), { recursive: true })
  for (const [path, { text, previous }] of writes) {
    checkPrevious(root, path, previous)
    writeAtomic(join(root, path), text, { exclusive: previous === undefined })
  }
}
