import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { waiting } from './discussion.mjs';
import { isolated } from './transition.mjs';
import { connectTakeover } from './takeover.mjs';
import { terminalLab } from './native-terminal.mjs';

const desktop = ['Xvfb', 'xauth', 'xvfb-run', 'dbus-run-session', 'gnome-terminal'].every(name => existsSync('/usr/bin/' + name))
  && existsSync('/usr/share/dbus-1/services/org.gnome.Terminal.service');

// Even when the developer has a desktop open, this test only uses a private X server, bus and home.
async function environment(t) {
  const HOME = mkdtempSync('/tmp/dotvibe-desktop-');
  // Limit service activation to the terminal. Desktop portals can otherwise mount filesystems in the test home.
  const service = 'org.gnome.Terminal.service';
  symlinkSync('/usr/share/dbus-1/services/' + service, join(HOME, service));
  const config = join(HOME, 'bus.conf');
  writeFileSync(config, '<busconfig><type>session</type><listen>unix:tmpdir=/tmp</listen><auth>EXTERNAL</auth>' +
    '<servicedir>' + HOME + '</servicedir><policy context="default"><allow send_destination="*"/>' +
    '<allow receive_sender="*"/><allow own="*"/></policy></busconfig>');
  const env = { HOME, XDG_RUNTIME_DIR: HOME, PATH: '/usr/bin', LANG: 'C.UTF-8', GSETTINGS_BACKEND: 'memory', NO_AT_BRIDGE: '1' };
  const helper = 'const {DISPLAY,XAUTHORITY,DBUS_SESSION_BUS_ADDRESS} = process.env;' +
    'console.log(JSON.stringify({DISPLAY,XAUTHORITY,DBUS_SESSION_BUS_ADDRESS}));process.stdin.resume()';
  const display = spawn('/usr/bin/xvfb-run', ['-a', 'dbus-run-session', '--config-file=' + config, '--', process.execPath, '-e', helper], {
    cwd: HOME, env, stdio: ['pipe', 'pipe', 'ignore']
  });
  const stopped = once(display, 'close');
  t.after(async () => { display.stdin.end(); await stopped; rmSync(HOME, { recursive: true }); });
  const [line] = await once(createInterface({ input: display.stdout }), 'line', { signal: AbortSignal.timeout(10000) });
  return { ...env, ...JSON.parse(line) };
}

test('DV-225 · the viewer can open a supervised GNOME Terminal on a private display', {
  skip: isolated.skip || !desktop
}, async t => {
  const desktop = await environment(t);
  const lab = terminalLab(t);
  const daemon = await lab.start(['--offline'], desktop);
  const { request, viewer, route } = await connectTakeover(lab, daemon);
  lab.invoke(['ticket', 'comment', lab.id, '--text', 'Keep the size.']);
  await request({ action: 'pause' }, await request());
  const plan = await (await viewer(route + '/preview')).json();
  assert.equal(plan.desktop, true);
  const start = await request({ action: 'open', grant: plan.grant, terminal: 'desktop' }, plan);
  const active = await waiting(request, v => v.phase === 'review' || v.note_ids.length > 0, 18000);
  assert.equal(active.phase, 'interactive', JSON.stringify(active.history));
  assert.equal(active.run_id, start.run_id);
  const thread = lab.invoke(['ticket', 'thread', lab.id]);
  assert.equal(thread.messages.at(-1).id, active.note_ids[0]);
  await request({ action: 'stop' }, { revision: active.stop_revision });
  const end = await waiting(request, v => v.phase === 'review');
  await request({ action: 'resume' }, end);
  assert.equal((await request()).phase, 'automatic');
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-225 · absent desktop support never selects a different terminal on its own', isolated, async t => {
  const lab = terminalLab(t);
  const daemon = await lab.start(['--offline'], { PATH: '/usr/bin', HOME: lab.root });
  const { request, viewer, route } = await connectTakeover(lab, daemon);
  await request({ action: 'pause' }, await request());
  const plan = await (await viewer(route + '/preview')).json();
  assert.equal(plan.desktop, false);
  assert.equal((await request({ action: 'open', grant: plan.grant, terminal: 'desktop' }, plan, 409)).code, 'terminalRequired');
  assert.equal((await request()).phase, 'paused');
});
