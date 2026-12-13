import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';

export const file = 'print-layout.txt';
export const original = 'paper=Letter\n' + Array.from({ length: 10 }, (_, i) => 'line ' + i + '\n').join('') + 'color=gray\n';
export const paper = original.replace('Letter', 'A4');
export const both = paper.replace('gray', 'blue');

export async function selectionLab(t, options = {}) {
  const lab = workerFixture(t);
  const { git, repo, knowledge, invoke } = lab;
  const manifest = join(knowledge, 'project.yaml');
  const spec = parse(readFileSync(manifest, 'utf8'));
  spec.actions = { 'project.checks': { script: 'verify.mjs', inputs: [file] } };
  writeFileSync(manifest, stringify(spec));
  git('switch', '-q', 'trial');
  writeFileSync(join(repo, file), original);
  writeFileSync(join(repo, 'verify.mjs'), [
    "import { readFileSync } from 'node:fs';",
    "const input = readFileSync('print-layout.txt', 'utf8');",
    "if (!input.startsWith('paper=A4') || input.includes('blue')) process.exit(8);"
  ].join('\n'));
  git('add', file, 'verify.mjs');
  git('commit', '-qm', 'Print fixture');
  git('switch', '-q', 'main');
  const extra = [];
  const remote = options.remote && join(lab.root, 'upstream.git');
  if (remote) {
    git('clone', '-q', '--bare', '.', remote);
    git('remote', 'add', 'origin', remote);
    git('fetch', '-q', 'origin');
    extra.push('--remote', 'origin');
  }
  if (options.policy) {
    const path = join(knowledge, 'workflow.yaml');
    const flow = parse(readFileSync(path, 'utf8'));
    flow.retry_policy = options.policy;
    writeFileSync(path, stringify(flow));
  }
  const { id } = invoke(['ticket', 'create', '--type', options.type ?? 'prototype', '--title', 'Try print layouts', '--branch', 'trial', ...extra]);
  const trial = invoke(['ticket', 'open', id]);
  const work = (...args) => git('-C', trial.path, ...args);
  function commit(text, subject) {
    writeFileSync(join(trial.path, file), text);
    work('add', file);
    work('commit', '-qm', subject);
    return work('rev-parse', 'HEAD');
  }
  const first = commit(paper, 'Change paper');
  const head = commit(both, 'Change color');
  const ticket = join(knowledge, 'tickets', id, 'ticket.md');
  const route = '/v1/tickets/' + id + '/selection';
  const cli = (verb, args = [], status = 0) => invoke(['ticket', verb, id, ...args], status);
  const view = (status = 0) => cli('selection', [], status);
  let daemon, viewer;
  async function restart() {
    if (daemon) {
      daemon.child.kill('SIGKILL');
      await daemon.closed;
    }
    daemon = await lab.start(options.online ? [] : ['--offline']);
    viewer = await connectViewer(lab, daemon);
  }
  await restart();
  async function request(body, revision, key, status = 200) {
    const response = await viewer(route, body && message(body, revision, key));
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  }
  return { ...lab, remote, work, trial, id, ticket, view, request, restart, route, cli, commit, first, head, daemon: () => daemon };
}
