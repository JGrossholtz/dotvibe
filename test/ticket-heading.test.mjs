import assert from 'node:assert/strict';
import test from 'node:test';
import { agentProject } from './workflow-runner.mjs';
import { installPeer, opus } from './claude-peer.mjs';
import { post } from './print-lab.mjs';
import { browserLab, browserOptions } from './browser.mjs';

test('DV-304 · identify the current stage and inspect its one assigned agent', browserOptions, async t => {
  const lab = await agentProject(t, 'normal', false);
  installPeer(lab.home, 'catalog');
  const config = await lab.get('agents');
  const reviewer = config.profiles.find(p => p.used_by.includes('review'));
  const response = await lab.request('agents', post({ agent: reviewer.id,
    settings: { name: reviewer.name, markdown: reviewer.markdown, runner: 'claude', model: opus, effort: 'high' }
  }, config.revision));
  assert.equal(response.status, 200);
  await lab.send('start');
  const { browser } = await browserLab(t, 'IT-TICKET-HEADING');
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.goto(lab.link());
  await page.locator('.lane.stage-spec .card').click();
  const ticket = page.getByRole('dialog');
  assert.equal(await ticket.getByText('Codex + Claude Code', { exact: true }).count(), 0);
  const id = ticket.locator('code[title^="Ticket ID"]');
  assert.ok((await id.getAttribute('title')).includes(lab.id));
  const heading = ticket.locator('.print-line').first();
  const stage = heading.getByRole('heading', { name: 'Spec', exact: true });
  assert.equal(await stage.evaluate(node => node.closest('.ticket-stage').previousElementSibling.className), 'type type-feature');
  const chatHeading = ticket.locator('.ticket-step');
  await chatHeading.getByText('Waiting for input', { exact: true }).waitFor();
  assert.equal(await stage.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(229, 245, 238)');
  const agent = chatHeading.getByRole('button', { name: 'Spec analyst', exact: true });
  const details = ticket.getByRole('tooltip');
  await agent.hover();
  await details.getByText('gpt-6.3-astra', { exact: true }).waitFor();
  await details.getByText('Codex', { exact: true }).waitFor();
  await details.getByText('Fresh on entry', { exact: true }).waitFor();
  await page.mouse.move(20, 200);
  await details.waitFor({ state: 'hidden' });
  await agent.focus();
  await details.getByText('Model default', { exact: true }).waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await agent.click();
  await details.waitFor();
  assert.ok(await details.evaluate(node => node.getBoundingClientRect().right <= innerWidth));
  assert.deepEqual(lab.calls(), []);
});
