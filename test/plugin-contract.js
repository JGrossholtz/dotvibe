import assert from 'node:assert/strict'
import { cp } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { workspace } from './setup.js'
import { put } from './plugin-setup.js'

// Exercise a real package in two disposable projects. Only Alpha starts enabled.
export async function pluginContract(t, folder) {
  const { root, home, a, b, cli, connect } = await workspace(t)
  const id = basename(folder)
  const source = join(home, 'catalog')
  await cp(folder, join(source, id), { recursive: true })
  await cli(root, 'install')
  async function project(path) {
    await cli(path, 'init')
    const { api, id: projectId } = await connect(path)
    async function request(resource, body, status = 200) {
      const response = await api('projects/' + projectId + '/' + resource, body && put(body))
      const result = await response.json()
      assert.equal(response.status, status, result.error)
      return result
    }
    const base = 'plugins/' + id
    return {
      path, request,
      enable: enabled => request(base, { enabled, source }),
      settings: settings => request(base, { settings }),
      begin: async () => JSON.parse(await cli(path, 'run', 'begin')),
      pause: run => cli(path, 'run', 'pause', run, 'Update settings'),
      resume: run => cli(path, 'run', 'resume', run),
      resolve: async (run, step) => JSON.parse(await cli(path, 'run', 'resolve', run, step)),
      bind: (run, instance, provider, session) => cli(path, 'run', 'bind', run, instance, provider, session),
      advance: (run, exit) => cli(path, 'run', 'advance', run, exit),
      runCommand: (run, name, input) => cli(path, 'run', 'plugin', run, id, name, input),
      view: async status => (await request(base + '/view', undefined, status)).text,
      action: (name, input, status) => request(base + '/actions/' + name, { input }, status),
      command: (name, input = '') => cli(path, 'plugin', id, name, input)
    }
  }
  const alpha = await project(a)
  const beta = await project(b)
  await alpha.enable(true)
  async function configure(values) {
    const { api } = await connect(a)
    const path = 'plugins/' + id + '/configuration'
    const { revision } = await (await api(path)).json()
    const response = await api(path, put({ values, revision }))
    assert.equal(response.status, 200)
  }
  return { alpha, beta, configure }
}
