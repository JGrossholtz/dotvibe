import { chatReader, queueSupervisor } from './codex-chat.js'
import { BusyThread, checkLogin, codexTurn, supervisorCli } from './codex-cli.js'
import { readText, revision } from './files.js'
import { prepareStart } from './inputs.js'
import { activePlugin, listPlugins, pluginError, pluginFile } from './plugins.js'
import { profile } from './profiles.js'
import { publish } from './plugin-runtime.js'
import { bind, createRun, runCommand } from './runs.js'
import { openRun, readProgress, readSnapshot, runList, saveProgress } from './run-store.js'
import { readConfiguration } from './state.js'
import { checkFolder } from './worktrees.js'

const active = new Map()
const watches = new Map()

function stopWatching(id) {
  clearTimeout(watches.get(id))
  watches.delete(id)
}

// Only a genuine supervisor question arms a watch. Legacy runs, interrupted
// processes and manual pauses never opt in just because the daemon restarted.
export function watchChat(project, run) {
  const { id, status, updatedAt, launch: settings } = run
  const chat = settings?.chat
  if (status !== 'paused' || !chat) return
  const read = chatReader(run)
  stopWatching(id)
  function schedule() {
    const timer = setTimeout(async () => {
      try {
        if (active.has(id)) return schedule()
        const result = await read()
        if (watches.get(id) !== timer) return
        if (!result) return schedule()
        await launch(project, settings.provider, id, { updatedAt }, { ...result, ticket: chat.ticket })
      } catch {
        if (watches.get(id) !== timer) return
        stopWatching(id)
        try {
          const record = readProgress(project, id)
          if (record.run.status !== 'paused' || record.run.updatedAt !== updatedAt) return
          delete record.run.launch.chat
          record.run.note = 'Could not verify the supervisor decision. Continue through Runs → Resume.'
          saveProgress(record.folder, record.run)
        } catch { /* The project or run may have been removed. */ }
      }
    }, 750)
    watches.set(id, timer)
  }
  schedule()
}

function launchSettings(project, prepared) {
  const editor = prepared.assignmentPlugin
  const settings = editor && readText(project.root, pluginFile(editor, 'agents.json'))
  const supervisor = editor && profile(project.root, 'project', JSON.parse(settings ?? '{}').project)
  return { settings, supervisor, ...readConfiguration() }
}

function launchInputs(prepared, plugin, { settings, dialogueLanguage }) {
  const key = revision(JSON.stringify([prepared.startupRevision, prepared.check, plugin.approval,
    plugin.manifestRevision, settings, dialogueLanguage]))
  return { key, settings, dialogueLanguage }
}

export function launchOptions(project, prepared) {
  const providers = listPlugins(project).filter(p => p.enabled && p.launcher)
  if (!providers.length) return { launchers: {} }
  const inputs = launchSettings(project, prepared)
  const launchers = {}
  if (!inputs.supervisor?.startManually) {
    for (const { id } of providers) {
      launchers[id] = launchInputs(prepared, activePlugin(project, id), inputs).key
    }
  }
  return { launchers, supervisorRevision: inputs.supervisor?.revision }
}

// Freeze the effective choices separately from manual starts and editable agent profiles.
function freeze(prepared, plugin, { settings, dialogueLanguage }) {
  const { graph, assignmentPlugin, contributions, snapshot, pluginIds } = prepared
  const profiles = JSON.parse(settings ?? '{}')
  const choices = Object.create(null)
  function select(instance, override) {
    const { agent } = graph.instances[instance]
    const { provider, model, effort } = profiles[agent] ?? {}
    const level = override || effort
    if (!provider && !model && !level) return {}
    const entry = Object.hasOwn(plugin.models, model) && plugin.models[model]
    if (provider !== plugin.id || !entry || (level && !Object.hasOwn(entry.reasoningEfforts, level))) {
      throw new Error('Choose a supported ' + plugin.name + ' model and effort for ' + agent + '.')
    }
    // Resume inherits the last effort, including a previous step's override.
    const fallback = Object.hasOwn(entry.reasoningEfforts, 'medium') ? 'medium' : undefined
    return { model: entry.cliModel ?? model, effort: level || fallback }
  }
  const supervisor = select('primary')
  for (const step of graph.steps) {
    choices[step.id] = select(step.instance, step.plugins?.[assignmentPlugin]?.effort)
  }
  const context = contributions.filter(item => item.id !== assignmentPlugin).map(item => item.text)
  const plan = { dialogueLanguage, context, supervisor, choices, manifest: plugin.manifestRevision }
  snapshot['launch.json'] = JSON.stringify(plan, null, 2)
  if (Buffer.byteLength(snapshot['launch.json']) > 2 * 1024 * 1024) throw new Error('Launch settings exceed 2 MB.')
  prepared.snapshotRevision = revision(JSON.stringify(snapshot))
  if (!pluginIds.includes(plugin.id)) pluginIds.push(plugin.id)
  return plan
}

export async function launch(project, provider, id, input, decision) {
  const plugin = activePlugin(project, provider)
  if (!input || typeof input !== 'object') throw new Error('Missing launch inputs.')
  if (!plugin.launcher) throw pluginError('No launcher available.', 404)
  await checkLogin()
  let run, plan
  if (id) {
    const record = openRun(project, id)
    if (active.has(id) || record.run.status !== 'paused' || record.run.launch?.provider !== provider ||
        record.run.updatedAt !== input.updatedAt || record.sessions.primary?.provider !== provider ||
        (!decision && (typeof input.answer !== 'string' || !input.answer.trim()))) {
      throw pluginError('Check the paused run and its supervisor session before continuing.', 409)
    }
    plan = JSON.parse(readSnapshot(record)['launch.json'])
    if (plan.manifest !== plugin.manifestRevision || activePlugin(project, provider).approval !== plugin.approval) {
      throw pluginError('Restore the original provider before continuing.', 409)
    }
    if (decision) {
      const { chat } = record.run.launch
      if (!watches.has(id) || !chat || chat.ticket !== decision.ticket || chat.thread !== record.sessions.primary.providerSessionId ||
          chat.visit !== record.run.history.length + 1 || chat.step !== record.run.currentStep ||
          (decision.action === 'advance' && !record.graph.transitions.some(t =>
            t.source === chat.step && t.id === decision.transition))) throw new Error('Invalid chat decision.')
    }
    run = runCommand(project, ['resume', id])
    stopWatching(id)
  } else {
    if (typeof input.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId)) {
      throw new Error('Missing launch request ID.')
    }
    const prepared = await prepareStart(project)
    const current = activePlugin(project, provider)
    const settings = launchSettings(project, prepared)
    if (settings.supervisor?.startManually) throw pluginError('Start this workflow manually.', 409)
    const inputs = launchInputs(prepared, current, settings)
    if (inputs.key !== input.revision || current.approval !== plugin.approval || current.manifestRevision !== plugin.manifestRevision) {
      throw pluginError('Launch inputs changed. Open Start again.', 409)
    }
    const existing = runList(project).find(r => r.launch?.requestId === input.requestId)
    if (existing) return { id: existing.id }
    plan = freeze(prepared, plugin, inputs)
    run = createRun(project, prepared, {}, { provider, requestId: input.requestId })
  }
  const controller = new AbortController()
  active.set(run.id, controller)
  supervise(project, run, plan, id ? input.answer : '', controller.signal, decision)
    .catch(error => console.error('Could not pause run ' + run.id, error.message))
    .finally(() => active.delete(run.id))
  return { id: run.id }
}

export function stopLaunch(id) {
  if (id) stopWatching(id)
  else for (const key of watches.keys()) stopWatching(key)
  if (id) active.get(id)?.abort()
  else for (const controller of active.values()) controller.abort()
}

function supervisorInstructions(ticket, exits, delegate) {
  const command = supervisorCli + ' run signal ' + ticket
  const commands = [command + ' pause   (question, ambiguity or failure)']
  if (delegate) commands.push(command + ' delegate   (give instructions to the assigned agent)')
  else for (const exit of exits) commands.push(command + ' advance ' + exit.id + '   (after performing this transition)')
  return `Before your final reply, execute exactly one of these standalone shell commands. Omit the parenthetical hints.
${commands.join('\n')}
Use the same commands when the user replies in this chat until dotvibe supplies a new ticket.
Write the final reply as ordinary text in the dialogue language. Give the user a question or result, or the delegate its instructions. Never include a command receipt or JSON decision.`
}

async function supervise(project, run, plan, answer, signal, decision) {
  const { id, launch: { provider } } = run
  let instance = 'primary'
  // Never apply a late result to a changed step, folder or visit.
  function current() {
    const record = openRun(project, id)
    if (signal.aborted || record.run.status !== 'running' || record.run.updatedAt !== run.updatedAt ||
        record.run.folder !== run.folder || record.run.history.length !== run.history.length || checkFolder(project, record)) {
      throw new Error('Run changed while the provider was working.')
    }
    return record
  }
  async function turn(key, choice, prompt, ticket) {
    instance = key
    await checkLogin()
    const record = current()
    if (activePlugin(project, provider).manifestRevision !== plan.manifest) throw new Error('Provider changed.')
    const session = record.sessions[key]
    if (session && session.provider !== provider) throw new Error('Session provider changed.')
    return codexTurn({ ...choice, folder: run.folder, session: session?.providerSessionId, prompt, signal, ticket,
      bind(thread) {
        const latest = current()
        bind(latest, key, provider, thread)
        saveProgress(latest.folder, latest.run)
        run = latest.run
      }
    }).catch(error => {
      if (!(error instanceof BusyThread) || key !== 'primary') throw error
      return queueSupervisor(current(), choice, ticket, prompt, signal)
    })
  }
  try {
    await publish(project, answer || decision ? 'run.resumed' : 'run.started', id)
    const snapshot = readSnapshot(current())
    while (run.status === 'running') {
      const { graph } = current()
      const step = graph.steps.find(item => item.id === run.currentStep)
      instance = step.instance
      const assignment = await runCommand(project, ['resolve', id, step.id])
      const delegated = assignment.action !== 'self'
      const exits = graph.transitions.filter(exit => exit.source === step.id)
      const choice = plan.choices[step.id]
      const supervisor = delegated ? plan.supervisor : choice
      const delivered = run.launch.delegatedVisit === run.history.length + 1
      const task = !delegated ? 'Perform the step yourself.' : delivered
        ? 'The delegate has already returned its result for this visit. Continue without repeating the work.'
        : 'Delegate to ' + step.instance + ' with relevant evidence and feedback. Wait for the result.'
      const prompt = `You supervise a tracked workflow. Report in ${plan.dialogueLanguage}.
${snapshot['agents/project/AGENT.md']}
${plan.context.join('\n')}
Run ${id}. Current step: ${step.title}. Instructions: ${assignment.prompt}
Outgoing transitions:
${exits.map(exit => '- ' + exit.id + ' → ' + exit.target + ' if ' + exit.condition + '\n  ' + exit.prompt).join('\n')}
${answer ? 'User reply to the paused visit: ' + answer : ''}
To check this visit and its exits, run ${supervisorCli} run current ${id} from the working folder.
Dotvibe manages sessions. Do not start agents yourself or change run progress directly.
${task}
After the work, evaluate only the outgoing conditions. If exactly one holds, execute its transition prompt once and signal advance. Otherwise pause.`
      let ticket = decision?.ticket ?? crypto.randomUUID()
      const ask = (text, delegate) => turn('primary', supervisor,
        text + '\n' + supervisorInstructions(ticket, exits, delegate), ticket)
      answer = ''
      let result = decision ?? await ask(prompt, delegated && !delivered)
      decision = undefined
      if (delegated && !delivered && result.action === 'delegate') {
        const agent = graph.instances[step.instance].agent
        const reply = await turn(step.instance, choice, `Perform only the assigned step. Return your result to the supervisor.
Do not control the workflow or choose exits.
${snapshot['agents/' + agent + '/AGENT.md']}
${assignment.prompt}
Supervisor message: ${result.message}`)
        ticket = crypto.randomUUID()
        result = await ask('Evaluate the outgoing transitions now. Delegate result:\n' + reply, false)
        if (result.action === 'pause') {
          const latest = current()
          latest.run.launch.delegatedVisit = latest.run.history.length + 1
          saveProgress(latest.folder, latest.run)
          run = latest.run
        }
      } else if (delegated && !delivered && result.action === 'advance') {
        throw new Error('The supervisor skipped the assigned session.')
      }
      const latest = current()
      if (result.action === 'pause') {
        latest.run.launch.chat = {
          ticket, thread: latest.sessions.primary.providerSessionId, step: step.id, visit: latest.run.history.length + 1
        }
        latest.run.status = 'paused'
        latest.run.note = result.message
        saveProgress(latest.folder, latest.run)
        watchChat(project, latest.run)
        await publish(project, 'run.paused', id)
        return
      }
      if (result.action !== 'advance') throw new Error('Unexpected delegation request.')
      run = await runCommand(project, ['advance', id, result.transition, result.message])
      await publish(project, run.status === 'completed' ? 'run.completed' : 'run.advanced', id)
    }
  } catch (error) {
    if (readProgress(project, id).run.status !== 'running') return
    await runCommand(project, ['pause', id, run.stepTitle + ' / ' + instance + ' — ' + error.message])
    await publish(project, 'run.paused', id)
  }
}
