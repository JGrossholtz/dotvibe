import { checkSupervisor, files, readText, revision } from './files.js'
import { requirements } from './plugin-fields.js'
import { listPlugins, pluginError } from './plugins.js'
import { parseWorkflow } from './workflow.js'

// Preview and begin must agree on every byte an agent will read, including late steps.
export function captureInputs(project) {
  const workflow = readText(project.root, files.workflow)
  const graph = workflow && parseWorkflow(workflow)
  if (!graph?.steps.length) throw new Error('Save at least one step in ' + files.workflow + '.')
  checkSupervisor(graph)
  const plugins = listPlugins(project)
  const missing = requirements(graph.steps, plugins)
  if (missing.length) {
    throw pluginError(missing.map(item => item.name + ' is ' + item.status + '.').join(' '), 409)
  }
  const agent = readText(project.root, files.agent)
  if (!agent?.trim()) throw new Error('Save instructions in ' + files.agent + '.')
  const snapshot = { 'skills.md': workflow, 'agents/project/AGENT.md': agent }
  for (const step of graph.steps) {
    const path = 'agents/' + graph.instances[step.instance].agent + '/AGENT.md'
    if (snapshot[path]) continue
    const text = readText(project.root, '.vibe/' + path)
    if (!text?.trim()) throw new Error('Step “' + step.title + '” requires instructions in .vibe/' + path + '.')
    snapshot[path] = text
  }
  const revisions = { workflow: revision(workflow), agent: revision(agent) }
  return { graph, plugins, snapshot, revisions, revision: revision(JSON.stringify(snapshot)) }
}
