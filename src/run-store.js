import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkedPath, readText, revision } from './files.js'
import { history, writeAtomic } from './state.js'
import { parseWorkflow } from './workflow.js'

const identifier = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const positions = new Map()
const processId = crypto.randomUUID()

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
  if (run.launch) run.launch.processId = processId
  run.updatedAt = new Date().toISOString()
  const text = JSON.stringify(run, null, 2) + '\n'
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw new Error('Run progress exceeds 2 MB.')
  writeAtomic(join(folder, 'run.json'), text)
  positions.delete(run.projectId)
}

export function publishRun(project, run, sessions, snapshot) {
  const relative = directory(project, run.id)
  run.number = runList(project).reduce((max, item) => Math.max(max, item.number), 0) + 1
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

function readRecord(project, id, { recover = true } = {}) {
  const folder = runFolder(project, id)
  let run
  try {
    run = JSON.parse(readText(folder, 'run.json'))
  } catch {
    throw new Error(`Cannot read run ${id}. Check run.json in ${folder}.`)
  }
  if (run?.projectId !== project.id || run.id !== id) throw new Error('Run not found.')
  if (recover && run.launch && run.status === 'running' && run.launch.processId !== processId) {
    rmSync(join(folder, 'supervisor-turn.json'), { force: true })
    run.status = 'paused'
    run.note = 'The daemon restarted. Check the workspace before continuing the original conversation.'
    saveProgress(folder, run)
  }
  if (!run.branch) run.folder = project.root
  if (run.history === undefined) {
    run.history = []
    run.historyIncomplete = true
  }
  return { folder, run }
}

// The caller can be a sandboxed CLI with no connection to the daemon.
// A reader in another process must never perform daemon restart recovery.
export function currentVisit(projects, root, id, ticket) {
  for (const project of projects) {
    if (!existsSync(join(history, directory(project, id)))) continue
    const record = readRecord(project, id, { recover: false })
    const { run } = record
    if (project.root !== root && !(run.branch && run.folder === root)) continue
    if (ticket !== undefined) {
      const pending = JSON.parse(readText(record.folder, 'supervisor-turn.json'))
      if (root !== run.folder || run.status !== 'running' || !run.launch || !identifier.test(ticket) ||
          pending?.ticket !== ticket || pending.updatedAt !== run.updatedAt) {
        throw new Error('No matching supervisor turn. Check the current run in Runs.')
      }
      return pending.prompt
    }
    const { steps, transitions } = parseWorkflow(readSnapshot(record)['skills.md'])
    const step = steps.find(item => item.id === run.currentStep)
    if (!step) throw new Error('Current step missing from the workflow snapshot.')
    const completed = run.status === 'completed'
    const exits = completed ? [] : transitions.filter(t => t.source === step.id)
    return {
      id, status: run.status, folder: run.folder, visit: run.history.length + (completed ? 0 : 1),
      step: { id: step.id, title: step.title, prompt: step.prompt, instance: step.instance }, exits
    }
  }
  throw new Error('Choose a run from this project.')
}

export function readProgress(project, id) {
  const record = readRecord(project, id)
  record.run.number ??= runList(project).find(item => item.id === id).number
  return record
}

export function runList(project, { skipDamaged = false } = {}) {
  if (!identifier.test(project.id)) throw new Error('Invalid project.')
  if (!existsSync(history)) return []
  const parent = checkedPath(history, project.id, { directory: true })
  if (!parent) return []
  const runs = readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && identifier.test(entry.name))
    .flatMap(entry => {
      try {
        const { history, ...summary } = readRecord(project, entry.name).run
        if (typeof summary.updatedAt !== 'string' || typeof summary.createdAt !== 'string' ||
            (summary.pluginIds !== undefined && !Array.isArray(summary.pluginIds))) {
          throw new Error('Invalid run metadata.')
        }
        return [summary]
      } catch (error) {
        if (skipDamaged) return []
        throw new Error(`Check ${entry.name}/run.json. ${error.message}`)
      }
    })
  // Give older runs stable numbers without rewriting history during a read.
  const legacy = runs.filter(run => run.number == null)
  if (legacy.length) {
    legacy.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const used = new Set(runs.map(run => run.number))
    let next = 1
    for (const run of legacy) {
      while (used.has(next)) next++
      run.number = next++
    }
  }
  return runs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number - a.number)
}

// Polling a visible workflow should not reread completed runs on every tick.
export function runPositions(project, workflowRevision) {
  if (!positions.has(project.id)) {
    const active = runList(project)
      .filter(run => run.status === 'running' || run.status === 'paused')
      .sort((a, b) => a.number - b.number)
      .map(({ id, number, title, status, currentStep, workflowRevision }) =>
        ({ id, number, title, status, currentStep, workflowRevision }))
    positions.set(project.id, active)
  }
  return positions.get(project.id).filter(run => run.workflowRevision === workflowRevision)
    .map(({ id, number, title, status, currentStep }) => ({ id, number, title, status, currentStep }))
}

export function readSnapshot({ folder, run }) {
  const snapshot = {}
  for (const path of run.files) {
    if (!['skills.md', 'source.md', 'launch.json'].includes(path) && !/^agents\/[a-z][a-z0-9-]*\/AGENT\.md$/.test(path)) {
      throw new Error('Invalid snapshot path.')
    }
    snapshot[path] = readText(folder, 'snapshot/' + path)
  }
  if (revision(JSON.stringify(snapshot)) !== run.revision) throw new Error('Run snapshot is missing or changed.')
  return snapshot
}

export function readSessions({ run, folder }) {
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
  return { sessions: problem ? {} : sessions, problem }
}

export function openRun(project, id) {
  const record = readProgress(project, id)
  const graph = parseWorkflow(readSnapshot(record)['skills.md'])
  const { run, folder } = record
  const { sessions, problem } = readSessions(record)
  if (problem && run.status === 'running') {
    run.status = 'paused'
    run.note = problem
    saveProgress(folder, run)
  }
  return { ...record, graph, sessions, problem }
}
