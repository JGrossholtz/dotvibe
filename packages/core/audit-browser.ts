import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Problem } from './errors.js';
import { git } from './git.js';
import { bwrap, policy } from './isolation.js';
import { exclusion, type Asset, type Inventory } from './inventory.js';
import { agentTool } from './project-sources.js';

const string = { type: 'string' };
const actions = ['click', 'fill', 'select', 'wait', 'scroll'];
export const previewTool = agentTool('preview_app',
  'Start the approved web app in an isolated offline browser. Each call starts fresh. Supply a local /path and replay steps using CSS selectors. Use fictitious values. Returns visible text, controls and a screenshot.',
  { path: string, steps: { type: 'array', items: { type: 'object', additionalProperties: false,
    properties: { action: { type: 'string', enum: actions }, selector: string, value: string }, required: ['action', 'selector'] } } }, ['path']);

export function recipe(args: Record<string, unknown>) {
  const { path, steps = [] } = args;
  if (typeof path !== 'string' || path.length > 1024 || !/^\/(?!\/)/.test(path) || /[\\\x00-\x1f]/.test(path)
      || Object.keys(args).some(k => k !== 'path' && k !== 'steps') || !Array.isArray(steps) || steps.length > 30
      || steps.some(s => !s || !actions.includes(s.action) || typeof s.selector !== 'string' || !s.selector || s.selector.length > 300
        || Object.keys(s).some(k => !['action','selector','value'].includes(k))
        || (s.value !== undefined && (typeof s.value !== 'string' || s.value.length > 500)))) throw new Problem('invalidRequest');
  return { path, steps };
}

export function previewApps(files: Asset[]) {
  return files.filter(f => !f.excluded && f.oid && /^(?:[\w.-]+\/)*index\.html$/.test(f.path)
    && !/(^|\/)(node_modules|dist|build|coverage|public|tests?|fixtures)\//i.test(f.path)).map(f => f.path);
}

export function buildInput(file: Asset, extra: boolean) {
  if (!file.excluded) return true;
  if (file.excluded === 'binary') return extra && file.bytes <= 4 * 1024 * 1024
    && /(^|\/)public\/assets\/[\w./-]+\.(?:png|webp|jpe?g|gif)$/i.test(file.path) && exclusion(file.path, file.bytes) === 'binary';
  // Source modules under src/**/exports implement export features. Keep actual data exports excluded.
  const path = file.path.replace(/((?:^|\/)src\/(?:[\w.-]+\/)*)exports\//, '$1/');
  return extra && ['private', 'omitted'].includes(file.excluded) && !exclusion(path, file.bytes)
    && file.kind === 'source' && /\.(?:[cm]?[jt]sx?|vue|svelte|s?css)$/i.test(file.path)
    && !/(^|\/)(?:\.|cypress\/|fixtures?\/|tests?\/|__tests__\/)|[._-](?:spec|test)\./i.test(file.path);
}

export function browserPath() {
  const candidate = [process.env.DOTVIBE_BROWSER, join(homedir(), '.local/bin/chrome'), '/usr/lib/chromium/chromium',
    '/opt/google/chrome/chrome'].find(p => p && existsSync(p));
  if (process.platform !== 'linux' || !candidate || !existsSync(bwrap)) return undefined;
  const path = realpathSync(candidate);
  // Only mount a dedicated Chromium distribution, never a generic bin or home directory.
  return existsSync(join(dirname(path), 'icudtl.dat')) ? path : undefined;
}

// Only staged snapshot files, the selected app's installed dependencies and a clean browser are mounted.
// Git metadata, the provider process and the developer's existing web servers are outside this namespace.
export async function previewApp(repo: string, inventory: Inventory, app: string, args: Record<string, unknown>,
  read: (file: Asset) => string | undefined, signal: AbortSignal, extra = false) {
  const input = recipe(args);
  const chrome = browserPath();
  if (!chrome || !previewApps(inventory.files).includes(app)) throw new Problem('providerScope');
  const prefix = app.slice(0, -'index.html'.length);
  const deps = join(repo, prefix, 'node_modules');
  const vite = inventory.files.some(f => f.path === prefix + 'package.json' && !f.excluded) &&
    existsSync(join(deps, 'vite/dist/node/index.js')) && realpathSync(deps) === deps;
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-web-'));
  try {
    let size = 0;
    for (const file of inventory.files) {
      if (!buildInput(file, extra) || !file.oid || !file.path.startsWith(prefix)) continue;
      const path = file.path.slice(prefix.length);
      if (path.split('/').some(s => !s || s === '..' || s === '.' || s === 'node_modules' || s.startsWith('.git'))) continue;
      await setImmediate();
      signal.throwIfAborted();
      const dir = join(repo, file.module);
      if (realpathSync(dir) !== dir) throw new Problem('unsafePath');
      const text = file.excluded === 'binary'
        ? git(dir, ['cat-file', 'blob', file.oid], { binary: true, maxBuffer: 5 * 1024 * 1024 }) ?? undefined
        : read(file);
      if (text === undefined) continue;
      size += Buffer.byteLength(text);
      if (size > 128 * 1024 * 1024) throw new Problem('previewUnavailable');
      mkdirSync(dirname(join(temp, path)), { recursive: true });
      writeFileSync(join(temp, path), text, { flag: 'wx', mode: 0o600 });
    }
    if (!existsSync(join(temp, 'index.html'))) throw new Problem('previewUnavailable');
    const driver = fileURLToPath(new URL('./audit-page.js', import.meta.url));
    const library = dirname(fileURLToPath(import.meta.resolve('playwright-core/package.json')));
    const { stdout } = await promisify(execFile)(bwrap, [...policy, '--proc', '/proc', '--dev', '/dev',
      '--tmpfs', '/tmp', '--setenv', 'HOME', '/tmp', '--setenv', 'PATH', '/usr/bin', '--setenv', 'LANG', 'C.UTF-8',
      '--ro-bind-try', '/etc/fonts', '/etc/fonts', '--ro-bind-try', '/usr/share/fonts', '/usr/share/fonts',
      '--ro-bind', dirname(chrome), '/browser', '--ro-bind', library, '/node_modules/playwright-core',
      '--ro-bind', driver, '/driver.mjs', '--ro-bind', temp, '/source',
      ...(vite ? ['--ro-bind', deps, '/deps/node_modules'] : []),
      '--remount-ro', '/', '--chdir', '/tmp', '--', '/usr/bin/node', '/driver.mjs',
      '/browser/' + basename(chrome), JSON.stringify(input)],
    { env: {}, cwd: '/', timeout: 90000, signal, killSignal: 'SIGKILL', maxBuffer: 1500000 });
    const data = JSON.parse(stdout);
    if (typeof data.text !== 'string' || data.text.length > 16000 || typeof data.jpeg !== 'string'
        || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(data.jpeg)) throw new Problem('previewUnavailable');
    return { text: data.text as string, imageUrl: 'data:image/jpeg;base64,' + data.jpeg };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
