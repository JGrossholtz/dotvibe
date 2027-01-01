import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { agentNames, requireEditor } from './profiles.js'
import { listPlugins } from './plugins.js'
import { assignmentRequest, sessionActions } from './plugin-runtime.js'
import { prepareStart } from './inputs.js'
import { openRun, publishRun, readProgress, readSnapshot, runList, runPositions, saveProgress } from './run-store.js'
import { writeAtomic } from './state.js'
import { attach, checkFolder } from './worktrees.js'

function binding(provider, providerSessionId) {
  if (!provider?.trim() || !providerSessionId?.trim()) throw new Error('Provide both provider and session ID.')
  return { provider, providerSessionId }
}

async function begin(project, args) {
  const string = { type: 'string' }
  const { values } = parseArgs({ args, options: { revision: string, title: string, provider: string, session: string } })
  return createRun(project, await prepareStart(project), values)
}

export function createRun(project, prepared, values, launch) {
  const { graph, snapshot, snapshotRevision, revisions, startupRevision, assignmentPlugin, pluginIds } = prepared
  if (values.revision !== undefined && values.revision !== startupRevision) {
    throw new Error('Saved inputs changed. Copy a fresh Start prompt.')
  }
  const sessions = {}
  if (values.provider !== undefined || values.session !== undefined) {
    sessions.primary = binding(values.provider, values.session)
  }
  const first = graph.steps.find(step => step.id === graph.entry)
  const run = {
    projectId: project.id, id: crypto.randomUUID(), title: values.title?.trim() || first.title,
    status: 'running', currentStep: first.id, stepTitle: first.title, note: '', history: [],
    createdAt: new Date().toISOString(), folder: project.root,
    workflowRevision: revisions.workflow, revision: snapshotRevision, files: Object.keys(snapshot), bound: Object.keys(sessions),
    agentNames: agentNames(project, graph), assignmentPlugin, pluginIds, launch
  }
  publishRun(project, run, sessions, snapshot)
  return showRun(project, run.id)
}

function runProblem(project, record) {
  const problem = record.problem || checkFolder(project, record)
  const { run, graph } = record
  if (problem || run.status !== 'paused') return problem
  const delegated = graph.steps.find(step => step.instance !== 'primary')
  if (delegated) {
    const plugin = graph.instances[delegated.instance].plugin ?? run.assignmentPlugin
    try {
      requireEditor(project, { plugin })
    } catch (error) {
      return error.message
    }
  }
}

export function showRun(project, id, record = openRun(project, id)) {
  const { run, folder, graph, sessions } = record
  const problem = runProblem(project, record)
  const snapshot = join(folder, 'snapshot')
  const titles = new Map(graph.steps.map(step => [step.id, step.title]))
  const exits = new Map(graph.transitions.map(edge => [edge.id, edge]))
  const history = run.history.map((entry, index) => {
    const edge = exits.get(entry.transitionId)
    if (edge?.source !== entry.stepId) throw new Error('Invalid run transition.')
    return {
      ...entry, visit: index + 1, title: titles.get(entry.stepId),
      condition: edge.condition, targetTitle: edge.target === 'end' ? 'End' : titles.get(edge.target)
    }
  })
  return {
    ...run, history, problem, sessions, instances: graph.instances, snapshot,
    workflow: join(snapshot, 'skills.md'), supervisor: join(snapshot, 'agents/project/AGENT.md')
  }
}

export function inspectRuns(project, id, resource) {
  if (!id) return runList(project)
  if (resource === 'snapshot') return readSnapshot(readProgress(project, id))
  const record = openRun(project, id)
  const run = showRun(project, id, record)
  // Older runs and standalone launches may have no assignment editor to render commands.
  const enabled = listPlugins(project).filter(plugin => plugin.enabled)
  if (run.status === 'paused' && run.launch?.chat) {
    if (record.graph.steps.find(step => step.id === run.currentStep)?.instance !== 'primary') {
      run.supervisorChatUrl = sessionActions(enabled, run.sessions.primary).chatUrl
    }
  }
  if (!enabled.some(plugin => plugin.assignments && plugin.id === run.assignmentPlugin)) {
    const providers = enabled.filter(plugin => plugin.launcher)
    if (providers.length) {
      run.sessionActions = Object.fromEntries(record.graph.steps.map(step =>
        [step.id, sessionActions(providers, run.sessions[step.instance])]))
    }
  }
  return run
}

export function runNotifications(project, revision) {
  return runPositions(project, revision).map(run => {
    const paused = run.status === 'paused'
    return {
      stepId: run.currentStep,
      runId: run.id,
      label: `Open run #${run.number} ${run.title.slice(0, 450)} · ${paused ? 'Paused' : 'Running'}`,
      shape: 'M3 6H21L12 20Z',
      text: '#' + run.number,
      textColor: paused ? '#955600' : '#116853'
    }
  })
}

async function resolveStep(project, { graph, folder, sessions, run }, step, plugin) {
  const instanceId = step.instance
  const path = 'agents/' + graph.instances[instanceId].agent + '/AGENT.md'
  const session = sessions[instanceId]
  let action = 'self'
  if (plugin) {
    const result = await assignmentRequest(project, plugin, 'resolve', {
      stepId: step.id, instanceId, bound: !!session
    })
    action = result.action
    if (session ? action !== 'resume' : action !== 'create') {
      throw new Error('The assignment plugin returned an invalid conversation action.')
    }
    const latest = openRun(project, run.id)
    if (latest.problem || checkFolder(project, latest) || latest.run.status !== 'running' ||
        latest.run.currentStep !== step.id || latest.run.updatedAt !== run.updatedAt ||
        JSON.stringify(latest.sessions[instanceId]) !== JSON.stringify(session)) {
      throw new Error('The run changed. Resolve the current step again.')
    }
  }
  return { action, instanceId, prompt: step.prompt, instructions: join(folder, 'snapshot', path), ...session }
}

export function bind({ folder, run, sessions }, id, provider, sessionId) {
  const next = binding(provider, sessionId)
  for (const [key, current] of Object.entries(sessions)) {
    const same = current.provider === provider && current.providerSessionId === sessionId
    if (same && key === id) return
    if (same || key === id) throw new Error('The instance or conversation is already bound.')
  }
  sessions[id] = next
  const text = JSON.stringify(sessions, null, 2) + '\n'
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw new Error('Session data exceeds 2 MB.')
  writeAtomic(join(folder, 'sessions.json'), text)
  run.bound.push(id)
}

function advance({ graph, run, sessions }, step, [exit, ...note]) {
  const edge = graph.transitions.find(edge => edge.id === exit && edge.source === step.id)
  if (!edge) throw new Error('Choose a transition from the current step.')
  if (step.instance !== 'primary' && !sessions[step.instance]) {
    throw new Error('Bind the delegated conversation before taking an exit.')
  }
  const entry = {
    stepId: step.id, transitionId: edge.id, completedAt: new Date().toISOString(), note: note.join(' ')
  }
  run.history.push(entry)
  run.note = edge.target === 'end' ? entry.note : ''
  if (edge.target === 'end') run.status = 'completed'
  else {
    run.currentStep = edge.target
    run.stepTitle = graph.steps.find(item => item.id === edge.target).title
  }
}

// Progress changes run synchronously in the daemon, using the frozen graph for every decision.
export function runCommand(project, [command, id, ...args]) {
  if (!project) throw new Error('Run this command in a registered project.')
  if (command === 'begin') return begin(project, id === undefined ? [] : [id, ...args])
  if (command === 'list') return runList(project)
  if (command === 'show') return showRun(project, id)
  // Pausing needs only the progress record, even when snapshot repair is required.
  if (command === 'pause') {
    const { run, folder } = readProgress(project, id)
    if (run.status !== 'running') throw new Error('Only a running workflow can be paused.')
    run.status = 'paused'
    run.note = args.join(' ')
    saveProgress(folder, run)
    try {
      return showRun(project, id)
    } catch (error) {
      return { ...run, problem: error.message }
    }
  }
  const record = openRun(project, id)
  const { run, graph, folder } = record
  if (run.status === 'completed') throw new Error('Run already completed.')
  const problem = runProblem(project, record)
  if (problem) throw new Error(problem)
  if (run.status === 'paused' && command !== 'resume') throw new Error('Run paused. Resume it first.')
  const step = graph.steps.find(step => step.id === run.currentStep)
  if (command === 'attach') attach(project, run, args[0])
  else if (command === 'resume') {
    if (run.status !== 'paused') throw new Error('Run already running.')
    if (run.launch) delete run.launch.chat
    run.status = 'running'
  } else {
    const plugin = step.instance === 'primary' ? null : requireEditor(project, {
      plugin: graph.instances[step.instance].plugin ?? run.assignmentPlugin
    })
    if (command === 'resolve') {
      if (args[0] !== step.id) throw new Error('Expected the current step ' + step.id + '.')
      return resolveStep(project, record, step, plugin)
    } else if (command === 'bind') {
      if (args.length !== 3 || !['primary', step.instance].includes(args[0])) {
        throw new Error('Bind the current instance to a provider and session ID.')
      }
      bind(record, ...args)
    } else if (command === 'advance') advance(record, step, args)
    else throw new Error('Unknown run command.')
  }
  saveProgress(folder, run)
  return showRun(project, id)
}
