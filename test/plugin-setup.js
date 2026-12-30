import { cp, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { emptyGraph } from '../src/graph.js'
import { serializeWorkflow } from '../src/workflow.js'

export async function catalog(home) {
  const folder = join(home, 'catalog', 'notes')
  await cp(new URL('../src/catalog/notes/', import.meta.url), folder, { recursive: true })
  return folder
}

export function example(plugins) {
  return {
    ...emptyGraph(), entry: 'review',
    steps: [{ id: 'review', title: 'Review', prompt: 'Check the patch.', instance: 'primary', plugins }],
    transitions: [{ id: 'ok', source: 'review', target: 'end', condition: 'Approved', prompt: 'Finish.' }]
  }
}

export async function prepare(folder, plugins) {
  const path = join(folder, '.vibe')
  await mkdir(join(path, 'agents/project'), { recursive: true })
  await writeFile(join(path, 'agents/project/AGENT.md'), 'Check the work.')
  await writeFile(join(path, 'skills.md'), serializeWorkflow(example(plugins)))
}

export function put(body) {
  return { method: 'PUT', body: JSON.stringify(body) }
}
