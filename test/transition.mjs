import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { changeTicket } from './pins.mjs';
import { connectViewer, message } from './conversation.mjs';

export const isolated = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };

export async function transitionLab(t, stage = 'test', configure = () => {}, branch = 'main') {
  const lab = workerFixture(t);
  const { invoke, knowledge } = lab;
  const file = join(knowledge, 'project.yaml');
  const manifest = parse(readFileSync(file, 'utf8'));
  manifest.actions = { 'project.checks': { script: 'verify.mjs', inputs: ['paper.txt'] } };
  writeFileSync(file, stringify(manifest));
  const workflow = join(knowledge, 'workflow.yaml');
  const flow = parse(readFileSync(workflow, 'utf8'));
  configure(flow);
  writeFileSync(workflow, stringify(flow));
  const { id } = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Check the paper', '--branch', branch]);
  const workspace = invoke(['ticket', 'open', id]);
  const ticket = join(knowledge, 'tickets', id, 'ticket.md');
  // Set up only the initial visit. Subsequent visits must be created by the product.
  if (stage !== 'spec') changeTicket({ ticket }, { stage, status: stage === 'test' ? 'queued' : 'awaiting_review' });
  const input = join(workspace.path, 'paper.txt');
  writeFileSync(input, 'A4');
  writeFileSync(join(workspace.path, 'verify.mjs'), [
    "import { readFileSync } from 'node:fs';",
    "if (readFileSync('paper.txt', 'utf8') !== 'A4') process.exit(7);"
  ].join('\n'));
  const check = (status = 0) => {
    const preview = invoke(['ticket', 'run', id]);
    return invoke(['ticket', 'run', id, '--authorize', preview.revision], status);
  };
  const propose = (result, run, args = [], status = 0) =>
    invoke(['ticket', 'complete-stage', id, '--result', result, ...(run ? ['--run', run] : []), ...args], status);
  const read = () => invoke(['ticket', 'show', id]);
  const history = () => invoke(['ticket', 'transitions', id]);
  const route = '/v1/tickets/' + id + '/transition-requests';
  let daemon = await lab.start(['--offline']);
  let viewer = await connectViewer(lab, daemon);
  const request = async (data, revision, key, status = 200) => {
    const response = await viewer(route, data && message(data, revision, key));
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    return body;
  };
  async function restart() {
    daemon.child.kill('SIGKILL');
    await daemon.closed;
    daemon = await lab.start(['--offline']);
    viewer = await connectViewer(lab, daemon);
  }
  return { ...lab, workspace, ticket, id, input, check, propose, read, history, workflow, flow, request, restart, route,
    connection: () => daemon };
}
