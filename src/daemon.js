import { createServer } from 'node:http'
import { readFileSync, realpathSync, rmSync } from 'node:fs'
import { claimDaemon, connection } from './state.js'
import { listProjects, projects, register } from './projects.js'
import { load, save, startupFiles } from './files.js'

const daemonId = crypto.randomUUID()
const secret = crypto.randomUUID()
const token = crypto.randomUUID()
const assets = new Map([
  ['/routes.js', [new URL('./routes.js', import.meta.url), 'text/javascript']],
  ['/inter.woff2', [import.meta.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), 'font/woff2']]
])
for (const name of ['index.html', 'app.js', 'ui.js', 'project.js', 'canvas.js', 'diagram.js', 'editor.js', 'editor.css', 'style.css', 'mark.svg']) {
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
  if (!cli && auth !== 'Bearer ' + token) return send(res, 401, { error: 'Reopen dotvibe from the terminal.' })
  if (['open', 'stop', 'register'].includes(path)) {
    if (!cli || req.method !== 'POST') return send(res, 403, { error: 'CLI access only.' })
    if (path === 'stop') {
      server.close()
      release()
      return send(res, 200, {})
    }
    const { root } = await readBody(req)
    if (path === 'register') return send(res, 200, register(root))
    const project = projects().find(p => p.root === realpathSync(root))
    return send(res, 200, { path: project ? '/projects/' + project.id : '/', token })
  }
  if (req.method === 'GET' && path === 'projects') return send(res, 200, listProjects())
  const route = /^projects\/([\w-]+)\/(agent|workflow|start)$/.exec(path)
  if (route) {
    const [, id, key] = route
    const project = projects().find(p => p.id === id)
    if (!project) return send(res, 404, { error: 'Project not found.' })
    if (key === 'start') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Read only.' })
      return send(res, 200, startupFiles(project.root))
    }
    if (req.method === 'GET') return send(res, 200, load(project.root, key))
    if (req.method === 'PUT') return send(res, 200, save(project.root, key, await readBody(req)))
  }
  send(res, 404, { error: 'Unknown request.' })
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const host = '127.0.0.1:' + req.socket.localPort
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    return send(res, 403, { error: 'Local requests only.' })
  }
  try {
    if (req.method === 'HEAD' && req.url === '/') {
      res.writeHead(200, { 'X-Dotvibe-Id': daemonId })
      return res.end()
    }
    if (req.url.startsWith('/api/')) return await api(req, res, req.url.slice(5))
    const page = req.url === '/' || /^\/projects\/[\w-]+$/.test(req.url)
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
  rmSync(connection, { force: true })
  process.off('exit', release)
}

server.listen(0, '127.0.0.1', () => {
  const info = { id: daemonId, port: server.address().port, pid: process.pid, secret }
  if (!claimDaemon(info)) return server.close()
  process.once('exit', release)
  process.once('SIGTERM', () => process.exit())
  process.once('SIGINT', () => process.exit())
})
