#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { home, install, registry, runningDaemon } from '../src/state.js'

const help = `Usage: dotvibe [install | init | stop | --no-open]

  install    Set up and start the local daemon
  init       Register the current folder
  stop       Stop the daemon without removing projects
  --no-open  Print a private browser link instead of opening it

Run dotvibe without arguments to open the current project or Home.`

async function connect() {
  if (!existsSync(registry)) throw new Error('Run dotvibe install first.')
  const existing = runningDaemon()
  if (existing) return existing
  const script = fileURLToPath(new URL('../src/daemon.js', import.meta.url))
  const child = spawn(process.execPath, [script], {
    cwd: home, detached: true, stdio: 'ignore',
    env: { ...process.env, DOTVIBE_HOME: home }
  })
  child.unref()
  for (let i = 0; i < 100; i++) {
    await delay(50)
    const info = runningDaemon()
    if (info) return info
    if (child.exitCode) break
  }
  throw new Error('Could not start the dotvibe daemon in ' + home)
}

async function request(info, action) {
  const response = await fetch(`http://127.0.0.1:${info.port}/api/${action}`, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + info.secret },
    body: JSON.stringify({ root: process.cwd() }),
    signal: AbortSignal.timeout(5000)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function openBrowser(url) {
  const [bin, ...args] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open']
  const child = spawn(bin, [...args, url], { stdio: 'ignore' })
  child.on('error', () => console.log('Open this private link in your browser:\n' + url))
  child.on('exit', code => {
    if (code !== 0) console.log('Open this private link in your browser:\n' + url)
  })
}

async function main([command, extra]) {
  if (command === '--help' || command === '-h') return console.log(help)
  if (extra || ![undefined, 'init', 'install', 'stop', '--no-open'].includes(command)) {
    throw new Error(help)
  }
  if (command === 'stop') {
    const info = runningDaemon()
    if (info) await request(info, 'stop')
    return console.log('Daemon stopped.')
  }
  if (command === 'install') install()
  const info = await connect()
  if (command === 'install') return console.log('Daemon ready. Run dotvibe init in a project folder.')
  if (command === 'init') {
    const project = await request(info, 'register')
    return console.log(`Registered ${project.root}\nRun dotvibe to open the project.`)
  }
  const { path, token } = await request(info, 'open')
  const url = `http://127.0.0.1:${info.port}${path}#${token}`
  if (command === '--no-open') return console.log(url)
  openBrowser(url)
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
