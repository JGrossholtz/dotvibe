// Executed as an isolated child only. No provider, host network, credentials or developer profile.
import { cpSync, existsSync, readFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const { path, steps } = JSON.parse(process.argv[3]!);
const root = '/tmp/app';
cpSync('/source', root, { recursive: true });
process.chdir(root);
async function start() {
  if (existsSync('/deps/node_modules')) {
    symlinkSync('/deps/node_modules', root + '/node_modules');
    const entry = '/deps/node_modules/vite/dist/node/index.js';
    const vite = await import(entry);
    const server = await vite.createServer({ root, mode: 'test', logLevel: 'silent', cacheDir: '/tmp/cache',
      configLoader: 'runner', server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null } });
    await server.listen();
    return server.httpServer.address().port;
  }
  const mime: Record<string, string> = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    try {
      const file = resolve(root, '.' + decodeURIComponent(new URL(req.url!, 'http://localhost').pathname));
      if (file !== root && !file.startsWith(root + '/')) throw Error();
      const name = file === root ? root + '/index.html' : file;
      res.setHeader('content-type', mime[extname(name)] ?? 'text/plain');
      res.end(readFileSync(name));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise<void>(ready => server.listen(0, '127.0.0.1', ready));
  return (server.address() as AddressInfo).port;
}

const origin = 'http://127.0.0.1:' + await start();
const browser = await chromium.launch({ executablePath: process.argv[2], args: ['--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, acceptDownloads: false, serviceWorkers: 'block' });
page.setDefaultTimeout(7500);
await page.context().route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
await page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
for (const step of steps) {
  const target = page.locator('css=' + step.selector);
  switch (step.action) {
    case 'click': await target.click(); break;
    case 'fill': await target.fill(step.value); break;
    case 'select': await target.selectOption(step.value); break;
    case 'wait': await target.waitFor({ state: 'visible' }); break;
    case 'scroll': await target.scrollIntoViewIfNeeded(); break;
    default: throw Error();
  }
}
if (new URL(page.url()).origin !== origin || await page.evaluate(() => document.contentType) !== 'text/html'
  || await page.locator('vite-error-overlay').count()) throw Error();
const controls = await page.locator('input,button,select,textarea,a').evaluateAll(nodes =>
  nodes.slice(0, 60).map(n => [n.tagName, n.id, n.getAttribute('name'), n.textContent?.slice(0, 80)]));
const text = (await page.locator('body').innerText()).slice(0, 9500) + '\n' + JSON.stringify(controls).slice(0, 6000);
const jpeg = (await page.screenshot({ type: 'jpeg', quality: 76, animations: 'disabled' })).toString('base64');
await browser.close();
process.stdout.write(JSON.stringify({ text, jpeg }), () => process.exit(0));
