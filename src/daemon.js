import { createServer } from 'node:http'
import { existsSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  browserOrigin, claimDaemon, connection, fallbackPort, home, isolated,
  readConfiguration, saveConfiguration, writeAtomic
} from './state.js'
import { listProjects, projects, reconnect, register } from './projects.js'
import { invoke, pluginCommand, publish } from './plugin-runtime.js'
import { editSources, pluginSources } from './plugin-sources.js'
import { clearApprovals, configurePlugin, listPlugins, pluginConfiguration, setInstallation } from './plugins.js'
import { files, load, readText, revision, save } from './files.js'
import { launch, launchOptions, stopLaunch, watchChat } from './launch.js'
import { prepareStart } from './inputs.js'
import { agentNames, profileEditor, saveProfile } from './profiles.js'
import { inspectRuns, runCommand, runNotifications } from './runs.js'
import { checkFolder, worktreeProject } from './worktrees.js'
import { readProgress, runList } from './run-store.js'

const daemonId = crypto.randomUUID()
const secret = crypto.randomUUID()
const token = crypto.randomUUID()
const keyFile = join(home, 'browser.key')
let browserKey = !isolated && existsSync(keyFile) ? readFileSync(keyFile, 'utf8') : null
const assets = new Map([
  ['/plugin-fields.js', [new URL('./plugin-fields.js', import.meta.url), 'text/javascript']],
  ['/routes.js', [new URL('./routes.js', import.meta.url), 'text/javascript']],
  ['/inter.woff2', [import.meta.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), 'font/woff2']]
])
for (const name of ['index.html', 'app.js', 'ui.js', 'project.js', 'runs.js', 'project.css', 'profile-editor.js', 'assignments.js',
  'plugins.js', 'plugins.css', 'plugin-configuration.js', 'notifications.js', 'canvas.js', 'diagram.js', 'editor.js', 'editor.css', 'style.css', 'mark.svg']) {
  const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }
  assets.set('/' + name, [new URL('../web/' + name, import.meta.url), type[name.split('.')[1]]])
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 2 * 1024 * 1024) throw new Error('Request too large.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

async function api(req, res, path) {
  const auth = req.headers.authorization
  const cli = auth === 'Bearer ' + secret && !req.headers.origin
  const paired = browserKey && auth === 'Bearer ' + browserKey
  if (!cli && !paired && auth !== 'Bearer ' + token) {
    return send(res, 401, { error: 'Reopen dotvibe from the terminal.' })
  }
  if (['open', 'stop', 'register', 'plugin', 'run', 'reconnect'].includes(path)) {
    if (!cli || req.method !== 'POST') return send(res, 403, { error: 'CLI access only.' })
    if (path === 'stop') {
      stopLaunch()
      server.close()
      release()
      return send(res, 200, {})
    }
    const { root, id, name, input, args, confirm } = await readBody(req)
    if (path === 'reconnect') return send(res, 200, reconnect(root, id, confirm, clearApprovals))
    if (path === 'register') return send(res, 200, register(root))
    const cwd = realpathSync(root)
    const project = projects().find(p => p.root === cwd)
    if (path === 'run') {
      const owner = worktreeProject(cwd, args) ?? project
      if (!owner) throw new Error('Run this command in a registered project or its attached worktree.')
      const [command, runId, plugin, action, ...values] = args
      if (command === 'plugin') {
        const problem = checkFolder(owner, readProgress(owner, runId))
        if (problem) throw new Error(problem)
        return send(res, 200, await pluginCommand(owner, plugin, action, values, runId))
      }
      if (['resume', 'advance', 'bind'].includes(command) && readProgress(owner, runId).run.launch) {
        throw new Error('This run is managed by its provider. Continue from Runs.')
      }
      const result = await runCommand(owner, args)
      if (command === 'pause') stopLaunch(runId)
      const events = { begin: 'started', pause: 'paused', resume: 'resumed',
        advance: result.status === 'completed' ? 'completed' : 'advanced' }
      if (Object.hasOwn(events, command)) {
        const warning = await publish(owner, 'run.' + events[command], result.id)
        if (warning) result.warning = warning
      }
      return send(res, 200, result)
    }
    if (path === 'plugin') {
      if (!project) return send(res, 404, { error: 'Run this command in a registered project.' })
      return send(res, 200, await pluginCommand(project, id, name, args ?? (input ? [input] : [])))
    }
    return send(res, 200, { path: project ? '/projects/' + project.id : '/', token })
  }
  if (req.method === 'GET' && path === 'projects') {
    if (!isolated && auth === 'Bearer ' + token) {
      if (!browserKey) {
        const key = crypto.randomUUID()
        writeAtomic(keyFile, key, { exclusive: true })
        browserKey = key
      }
      res.setHeader('X-Dotvibe-Session', browserKey)
    }
    return send(res, 200, listProjects())
  }
  if (path === 'configuration') {
    if (req.method === 'GET') return send(res, 200, readConfiguration())
    if (req.method === 'PUT') return send(res, 200, saveConfiguration(await readBody(req)))
  }
  if (path === 'plugin-sources') {
    if (req.method === 'GET') return send(res, 200, pluginSources())
    if (req.method === 'PUT') return send(res, 200, editSources(await readBody(req)))
  }
  if (path === 'plugins' && req.method === 'GET') return send(res, 200, listPlugins())
  const config = /^plugins\/([\w-]+)\/configuration$/.exec(path)
  if (config) {
    if (req.method === 'GET') return send(res, 200, pluginConfiguration(config[1]))
    if (req.method === 'PUT') return send(res, 200, pluginConfiguration(config[1], await readBody(req)))
    return send(res, 405, { error: 'Use GET or PUT.' })
  }
  const install = /^plugins\/([\w-]+)$/.exec(path)
  if (install && req.method === 'PUT') {
    const { installed, source } = await readBody(req)
    setInstallation(install[1], installed, source)
    return send(res, 200, listPlugins())
  }
  const route = /^projects\/([\w-]+)\/(agent|workflow|start|notifications|runs(?:\/[\w-]+(?:\/snapshot)?)?|(?:runs\/[\w-]+\/)?plugins(?:\/[\w-]+){0,3})$/.exec(path)
  if (route) {
    const [, id, resource] = route
    const parts = resource.split('/')
    const runId = parts[0] === 'runs' && parts[2] === 'plugins' ? parts.splice(0, 2)[1] : undefined
    const [key, plugin, action, name] = parts
    const project = projects().find(p => p.id === id)
    if (!project) return send(res, 404, { error: 'Project not found.' })
    if (key === 'notifications') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Read only.' })
      const saved = revision(readText(project.root, files.workflow))
      return send(res, 200, { revision: saved, notifications: runNotifications(project, saved) })
    }
    if (key === 'runs') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Read only.' })
      return send(res, 200, inspectRuns(project, plugin, action))
    }
    if (key === 'plugins') {
      if (plugin && action === 'launch' && !name && req.method === 'PUT') {
        return send(res, 200, await launch(project, plugin, runId, await readBody(req)))
      }
      if (!runId && !plugin && req.method === 'GET') return send(res, 200, listPlugins(project))
      if (!runId && action === 'editor' && !name && req.method === 'GET') {
        return send(res, 200, await profileEditor(project, plugin))
      }
      if (!runId && action === 'profiles' && name && req.method === 'PUT') {
        const result = await saveProfile(project, plugin, name, await readBody(req))
        const warning = await publish(project, 'agent.saved')
        return send(res, 200, { ...result, warning })
      }
      if (!runId && action === 'notifications' && !name && req.method === 'GET') {
        return send(res, 200, await invoke(project, plugin, 'notifications'))
      }
      if (runId && action === 'current-step' && !name && req.method === 'GET') {
        return send(res, 200, await invoke(project, plugin, 'currentStep', '', '', [], runId))
      }
      if (runId && action === 'step-history' && !name && req.method === 'GET') {
        return send(res, 200, await invoke(project, plugin, 'stepHistory', '', '', [], runId))
      }
      if (action === 'view' && !name && req.method === 'GET') {
        return send(res, 200, await invoke(project, plugin, 'view', '', '', [], runId))
      }
      if (action === 'actions' && name && req.method === 'PUT') {
        const { input } = await readBody(req)
        return send(res, 200, await invoke(project, plugin, 'action', name, input, [], runId))
      }
      if (!runId && plugin && !action && req.method === 'PUT') {
        configurePlugin(project, plugin, await readBody(req))
        return send(res, 200, listPlugins(project))
      }
      return send(res, 404, { error: 'Unknown plugin request.' })
    }
    if (key === 'start') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Read only.' })
      const prepared = await prepareStart(project)
      const { startupRevision, revisions, packages, stepPrompts, context, ignoredPlugins, fallbackSteps, delegated } = prepared
      return send(res, 200, { files, revision: startupRevision, revisions, packages, stepPrompts, context,
        ignoredPlugins, fallbackSteps, delegated, ...launchOptions(project, prepared), ...readConfiguration() })
    }
    if (req.method === 'GET') {
      const data = load(project.root, key)
      if (key === 'workflow' && Object.keys(data.value.instances).length > 1) {
        data.agentNames = agentNames(project, data.value)
      }
      return send(res, 200, data)
    }
    if (req.method === 'PUT') {
      const result = save(project.root, key, await readBody(req), key === 'workflow' ? listPlugins(project) : undefined)
      const warning = await publish(project, key + '.saved')
      if (warning) result.warning = warning
      return send(res, 200, result)
    }
  }
  send(res, 404, { error: 'Unknown request.' })
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const port = req.socket.localPort
  const origin = 'http://' + req.headers.host
  const loopback = new URL('http://127.0.0.1:' + port).origin
  if ((origin !== loopback && origin !== browserOrigin(port)) ||
      (req.headers.origin && req.headers.origin !== origin)) {
    return send(res, 403, { error: 'Local requests only.' })
  }
  try {
    if (req.method === 'HEAD' && req.url === '/') {
      res.writeHead(200, { 'X-Dotvibe-Id': daemonId })
      return res.end()
    }
    if (req.url.startsWith('/api/')) return await api(req, res, req.url.slice(5))
    const page = req.url === '/' || /^\/projects\/[\w-]+$/.test(req.url) || /^\/plugins\/[\w-]+\/configuration$/.test(req.url)
    const asset = assets.get(page ? '/index.html' : req.url)
    if (!asset || req.method !== 'GET') return send(res, 404, { error: 'Not found.' })
    const data = readFileSync(new URL(asset[0]))
    res.writeHead(200, { 'Content-Type': asset[1] })
    res.end(data)
  } catch (error) {
    send(res, error.status ?? 400, { error: error.message })
  }
})

function release() {
  stopLaunch()
  rmSync(connection, { force: true })
  process.off('exit', release)
}

const activated = process.env.LISTEN_PID === String(process.pid) && process.env.LISTEN_FDS === '1'
const listen = activated ? { fd: 3 } : { port: isolated ? 0 : fallbackPort, host: '127.0.0.1' }
server.listen(listen, () => {
  const { address, port } = server.address()
  if (address !== '127.0.0.1') return server.close()
  const info = { id: daemonId, port, pid: process.pid, secret }
  if (!claimDaemon(info, activated)) return server.close()
  // A damaged history must not prevent other projects from opening.
  for (const project of projects()) {
    try {
      for (const run of runList(project, { skipDamaged: true })) watchChat(project, run)
    } catch (error) {
      console.error('Could not restore chat watches for ' + project.id, error.message)
    }
  }
  process.once('exit', release)
  process.once('SIGTERM', () => process.exit())
  process.once('SIGINT', () => process.exit())
})
