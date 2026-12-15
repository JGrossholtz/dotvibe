import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { workerFixture } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';
import { proposed } from './corrections.mjs';
import { changeTicket } from './pins.mjs';
import { runnerLab, until } from './runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

async function save(call, current, fields) {
  const response = await call('/v1/agents', message(fields, current.revision));
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify([fields, result.code]));
  return result;
}

test('DV-330 · each stage accepts another profile without changing stage authority', async t => {
  const lab = workerFixture(t);
  const server = await lab.start(['--offline']);
  const call = await connectViewer(lab, server);
  let view = await (await call('/v1/agents')).json();
  const original = view.stages;
  for (const stage of original) {
    const agent = stage.id === 'review' ? 'developer' : stage.id === 'validation' ? 'analyst' : 'reviewer';
    view = await save(call, view, { stage: stage.id, agent, prompt: 'Check the outcome.' });
    const updated = view.stages.find(s => s.id === stage.id);
    assert.equal(updated.agent_id, agent);
    for (const key of ['mode','action','gates','transitions','read_only','allowed_context','resolution']) {
      assert.deepEqual(updated[key], stage[key]);
    }
    assert.ok(view.profiles.find(p => p.id === agent).used_by.includes(stage.id));
  }
  assert.equal(view.stages.find(s => s.id === 'review').session_policy, 'fresh_independent');
  assert.equal((await call('/v1/agents', message({ stage: 'validation', agent: 'missing' }, view.revision))).ok, false);
  view = await save(call, view, { stage: 'validation', agent: null });
  const { prompt, prompt_file, ...unassigned } = view.stages.find(s => s.id === 'validation');
  assert.equal(prompt, 'Check the outcome.', 'the stage file survives unassignment');
  const { prompt: previousPrompt, prompt_file: previousPath, ...authority } = original.find(s => s.id === 'validation');
  assert.notEqual(prompt_file, previousPath);
  assert.deepEqual(unassigned, authority);
  lab.invoke(['stop']);
  await server.closed;
});

test('DV-330 · read-only Validation advice resumes the verified Spec session and cannot approve', async t => {
  const { lab } = await proposed(t);
  const call = await connectViewer(lab, lab.connection(), ['--allow-spec']);
  const before = await (await call('/v1/agents')).json();
  await save(call, before, { stage: 'validation', agent: 'analyst', group: 'default', prompt: 'Assess page size.' });
  // Enter a synthetic validation visit. No human acceptance is recorded.
  changeTicket(lab, { stage: 'validation', status: 'awaiting_review', visit_id: 'visit-' + randomUUID(), context_id: 'context-' + randomUUID() });
  execFileSync('git', ['commit', '--allow-empty', '-m', 'Synthetic candidate'], { cwd: lab.workspace.path });
  const ticket = readFileSync(lab.ticket, 'utf8');
  const body = { advice: 'What should I verify?' };
  const path = lab.route + '/preview';
  assert.equal((await lab.viewer(path, message(body, ''))).status, 403);
  const result = await (await call(path, message(body, ''))).json();
  assert.equal(result.advice?.mode, 'resume', JSON.stringify(result.code));
  assert.equal(result.access, 'project_read');
  assert.equal(result.profile, 'analyst');
  const sent = await call(lab.route, message(body, result.revision, result.revision));
  assert.equal(sent.status, 202);
  const completed = await until(lab, (await sent.json()).run_id);
  assert.equal(completed.status, 'completed', completed.reason);
  assert.equal(completed.output.text, 'Check Letter paper.');
  await lab.disconnect();
  await lab.connect();
  const after = await connectViewer(lab, lab.connection(), ['--allow-spec']);
  const next = await (await after(path, message(body, ''))).json();
  assert.equal(next.advice?.mode, 'resume', next.code);
  const stale = await save(after, await (await after('/v1/agents')).json(), { agent: 'analyst', add_session: true });
  const group = stale.profiles.find(p => p.id === 'analyst').sessions[0];
  await save(after, stale, { stage: 'validation', agent: 'analyst', group });
  assert.equal((await after(lab.route, message(body, next.revision, next.revision))).status, 409);
  const fresh = await (await after(path, message(body, ''))).json();
  assert.equal(fresh.advice?.mode, 'fresh', fresh.code);
  assert.equal(readFileSync(lab.ticket, 'utf8'), ticket);
  await lab.disconnect();
});

test('DV-330 · verify the candidate and ask the Spec analyst inside Validation', browserOptions, async t => {
  const { lab } = await proposed(t);
  const before = await (await lab.viewer('/v1/agents')).json();
  await save(lab.viewer, before, { stage: 'validation', agent: 'analyst', prompt: 'Assess page size.' });
  changeTicket(lab, { stage: 'validation', status: 'awaiting_review', visit_id: 'visit-' + randomUUID(), context_id: 'ctx-' + randomUUID() });
  const { browser, snapshot } = await browserLab(t, 'IT-ADVICE-330');
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  await page.locator('.card').first().click();
  const button = name => page.getByRole('button', { name, exact: true });
  const question = page.getByRole('textbox').last();
  await question.fill('Does the selected paper size match?');
  await button('Ask for advice').click();
  await page.getByText('Does the selected paper size match?', { exact: true }).waitFor();
  await page.getByText('Continue from Spec', { exact: true }).waitFor();
  await button('Send to agent').click();
  await page.getByRole('log').getByText('Check Letter paper.', { exact: true }).waitFor();
  assert.equal(await question.inputValue(), '');
  await snapshot(page, 'validation');
  await lab.disconnect();
});

test('DV-330 · reassign Review to the analyst but keep its read-only turn separate', async t => {
  const lab = runnerLab(t);
  const daemon = await lab.start(['--offline']);
  const call = await connectViewer(lab, daemon);
  const view = await (await call('/v1/agents')).json();
  await save(call, view, { stage: 'review', agent: 'analyst', group: 'default' });
  changeTicket(lab, { stage: 'review', status: 'awaiting_review' });
  const plan = lab.ask();
  assert.equal(plan.profile, 'analyst');
  assert.equal(plan.access, 'project_read');
  assert.equal(plan.advice, undefined);
  const result = await until(lab, lab.ask(plan.revision).run_id);
  assert.equal(result.status, 'completed', result.reason);
  assert.equal(result.discussion, undefined);
  assert.equal(result.implementation, undefined);
  lab.invoke(['stop']);
  await daemon.closed;
});
