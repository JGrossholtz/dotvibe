import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedPath, readText, revision } from './files.js'
import { history, writeAtomic } from './state.js'
import { parseWorkflow } from './workflow.js'

const identifier = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

function directory(project, id) {
  if (!identifier.test(project.id) || !identifier.test(id)) throw new Error('Run not found.')
  return project.id + '/' + id
}

export function runFolder(project, id) {
  const relative = directory(project, id)
  if (!existsSync(history)) throw new Error('Run not found.')
  const folder = checkedPath(history, relative, { directory: true })
  if (!folder) throw new Error('Run not found.')
  return folder
}

export function saveProgress(folder, run) {
  run.updatedAt = new Date().toISOString()
  writeAtomic(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n')
}

export function publishRun(project, run, sessions, snapshot) {
  const relative = directory(project, run.id)
  mkdirSync(history, { recursive: true, mode: 0o700 })
  checkedPath(history, project.id, { directory: true })
  const parent = join(history, project.id)
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  const staging = mkdtempSync(join(parent, '.pending-'))
  try {
    for (const [file, text] of Object.entries(snapshot)) {
      const path = join(staging, 'snapshot', file)
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      writeFileSync(path, text, { flag: 'wx', mode: 0o400 })
    }
    writeAtomic(join(staging, 'sessions.json'), JSON.stringify(sessions, null, 2) + '\n')
    saveProgress(staging, run)
    renameSync(staging, join(history, relative))
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

export function readProgress(project, id) {
  const folder = runFolder(project, id)
  const run = JSON.parse(readText(folder, 'run.json'))
  if (run?.projectId !== project.id || run.id !== id) throw new Error('Run not found.')
  if (!run.branch) run.folder = project.root
  return { folder, run }
}

export function runList(project) {
  if (!identifier.test(project.id)) throw new Error('Invalid project.')
  if (!existsSync(history)) return []
  const parent = checkedPath(history, project.id, { directory: true })
  if (!parent) return []
  return readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && identifier.test(entry.name))
    .map(entry => readProgress(project, entry.name).run)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function readSnapshot({ folder, run }) {
  const snapshot = {}
  for (const path of run.files) {
    if (!['skills.md', 'source.md'].includes(path) && !/^agents\/[a-z][a-z0-9-]*\/AGENT\.md$/.test(path)) {
      throw new Error('Invalid snapshot path.')
    }
    snapshot[path] = readText(folder, 'snapshot/' + path)
  }
  if (revision(JSON.stringify(snapshot)) !== run.revision) throw new Error('Run snapshot is missing or changed.')
  return snapshot
}

export function openRun(project, id) {
  const record = readProgress(project, id)
  const graph = parseWorkflow(readSnapshot(record)['skills.md'])
  const { run, folder } = record
  let sessions
  try {
    sessions = JSON.parse(readText(folder, 'sessions.json'))
  } catch {
    // Keep details readable when a binding file needs repair.
  }
  const missing = run.bound.find(key => {
    const binding = sessions?.[key]
    return ![binding?.provider, binding?.providerSessionId].every(value => typeof value === 'string' && value.trim())
  })
  const problem = missing ? 'Missing provider session ID for ' + missing + '. Restore the original binding.'
    : !sessions || Array.isArray(sessions) || typeof sessions !== 'object' ? 'Restore the original sessions.json.' : ''
  if (problem && run.status === 'running') {
    run.status = 'paused'
    run.note = problem
    saveProgress(folder, run)
  }
  return { ...record, graph, sessions: problem ? {} : sessions, problem }
}
