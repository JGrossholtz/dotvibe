import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { projects } from './projects.js'
import { readProgress, saveProgress } from './run-store.js'

function git(root, ...args) {
  return execFileSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 2000
  }).trimEnd()
}

function branchAt(project, folder) {
  const [base, common, branch] = git(folder, '--show-toplevel', '--git-common-dir', '--abbrev-ref', 'HEAD').split('\n')
  if (!branch || branch === 'HEAD' || base !== folder || common !== git(project.root, '--git-common-dir')) {
    throw new Error('Expected a worktree on a branch of this repository.')
  }
  return branch
}

export function attach(project, run, path) {
  if (run.branch || !path) throw new Error('Attach one Git worktree to this run.')
  try {
    const folder = realpathSync(resolve(project.root, path))
    const branch = branchAt(project, folder)
    if (folder === project.root) throw new Error()
    run.folder = folder
    run.branch = branch
  } catch {
    throw new Error('Choose a separate Git worktree on a branch of this repository.')
  }
}

// A moved project follows its registration. An attached worktree never falls back to the root.
export function checkFolder(project, { run, folder }) {
  if (!run.branch) {
    run.folder = project.root
    return
  }
  if (run.status === 'completed') return
  try {
    if (branchAt(project, run.folder) === run.branch) return
  } catch {
    // The recorded path may have disappeared or now belong to a different repository.
  }
  const problem = 'Restore the worktree at ' + run.folder + ' on branch ' + run.branch + ' before resuming.'
  if (run.status === 'running') {
    run.status = 'paused'
    run.note = problem
    saveProgress(folder, run)
  }
  return problem
}

export function worktreeProject(root, [command, id]) {
  if (!id || command === 'begin' || command === 'list') return
  return projects().find(project => {
    try {
      const { run } = readProgress(project, id)
      return run.branch && run.folder === root
    } catch {
      return false
    }
  })
}
