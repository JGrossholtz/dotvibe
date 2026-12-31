import { checkSupervisor, files, readText, revision } from './files.js'
import { requirements, stepContributions, withoutUnavailable } from './plugin-fields.js'
import { activePlugin, listPlugins, pluginError, pluginFile } from './plugins.js'
import { startupContext } from './plugin-runtime.js'
import { parseWorkflow, serializeWorkflow } from './workflow.js'

// Preview and begin must agree on every byte an agent will read, including late steps.
function captureInputs(project) {
  const workflow = readText(project.root, files.workflow)
  const original = workflow && parseWorkflow(workflow)
  if (!original?.steps.length) throw new Error('Save at least one step in ' + files.workflow + '.')
  checkSupervisor(original)
  const plugins = listPlugins(project)
  const missing = requirements(original, plugins)
  const blocking = missing.filter(item => item.blocking)
  if (blocking.length) {
    throw pluginError(blocking.map(item => item.name + ' is ' + item.status + '.').join(' '), 409)
  }
  const graph = withoutUnavailable(original, missing)
  const agent = readText(project.root, files.agent)
  if (!agent?.trim()) throw new Error('Save instructions in ' + files.agent + '.')
  const snapshot = { 'skills.md': workflow, 'agents/project/AGENT.md': agent }
  const stepPrompts = []
  for (const step of graph.steps) {
    const textToAdd = stepContributions(step, plugins).filter(item => item.prompt)
      .map(item => item.name + '\n' + item.prompt).join('\n\n')
    if (textToAdd) {
      stepPrompts.push({ id: step.id, text: textToAdd })
      step.prompt += '\n\n' + textToAdd
    }
    const path = 'agents/' + graph.instances[step.instance].agent + '/AGENT.md'
    if (snapshot[path]) continue
    const text = readText(project.root, '.vibe/' + path)
    if (!text?.trim()) throw new Error('Step “' + step.title + '” requires instructions in .vibe/' + path + '.')
    snapshot[path] = text
  }
  if (stepPrompts.length || missing.length) {
    snapshot['source.md'] = workflow
    snapshot['skills.md'] = serializeWorkflow(graph)
    if (Buffer.byteLength(snapshot['skills.md']) > 2 * 1024 * 1024) throw new Error('Expanded workflow exceeds 2 MB.')
  }
  const revisions = { workflow: revision(workflow), agent: revision(agent) }
  const ignoredPlugins = missing.filter(item => !item.sessionsOnly).map(item => item.id)
  const fallbackSteps = missing.flatMap(item => item.fallbackSteps)
  const delegated = graph.steps.some(step => step.instance !== 'primary')
  const assignmentPlugin = plugins.find(plugin => plugin.enabled && plugin.assignments)?.id
  const sources = plugins.filter(plugin => plugin.enabled && plugin.context &&
    (plugin.assignments || !Object.keys(plugin.stepFields).length || graph.steps.some(step => step.plugins?.[plugin.id])))
  const snapshotRevision = revision(JSON.stringify(snapshot))
  const inputs = sources.map(({ id }) => {
    const { approval, settings, userConfiguration } = activePlugin(project, id)
    return [id, approval, settings, userConfiguration, readText(project.root, pluginFile(id, 'state.json'))]
  })
  const check = revision(JSON.stringify([snapshotRevision, assignmentPlugin, inputs]))
  return { graph, sources, snapshot, revisions, stepPrompts, ignoredPlugins, fallbackSteps, delegated,
    snapshotRevision, assignmentPlugin, check }
}

export async function prepareStart(project) {
  const saved = captureInputs(project)
  const contributions = await startupContext(project, saved.graph.steps, saved.sources)
  if (saved.sources.length && captureInputs(project).check !== saved.check) {
    throw pluginError('Start inputs changed. Copy a fresh Start prompt.', 409)
  }
  const owner = saved.delegated ? saved.assignmentPlugin : null
  const startupRevision = revision(JSON.stringify([saved.snapshotRevision, owner, contributions]))
  return { ...saved, startupRevision, context: contributions.map(item => item.text),
    contextPlugins: contributions.map(item => item.id) }
}
