import assert from 'node:assert/strict';
import test from 'node:test';
import { post } from './print-lab.mjs';
import { agentProject } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

test('DV-300 · drag Spec to a new agent session and run with stage effort', browserOptions, async t => {
  const lab = await agentProject(t, 'normal', false);
  const { browser } = await browserLab(t, 'IT-AGENT-SESSIONS');
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.setDefaultTimeout(7000);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.link());
  await button('Configuration').click();
  await page.getByRole('tab', { name: 'Agents', exact: true }).click();
  await button('Agent files').click();
  await button('New agent').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Display name').fill('Margin analyst');
  await dialog.getByRole('button', { name: 'Create agent' }).click();
  await button('Edit Margin analyst').waitFor();
  await button('Sessions').click();
  const agent = page.getByRole('region', { name: 'Margin analyst', exact: true });
  await agent.getByRole('button', { name: 'New session' }).click();
  const zone = agent.getByRole('group', { name: 'Session 2' });
  await page.locator('[data-stage=spec] .drag-handle').dragTo(zone, { steps: 12 });
  await zone.getByRole('button', { name: 'Configure Spec' }).waitFor();
  await zone.getByLabel('Reasoning effort').selectOption('high');
  await page.waitForFunction(() => !document.querySelector('[aria-busy=true].sessions'));
  await button('Kanban').click();
  await button('Configuration').click();
  await page.getByRole('tab', { name: 'Agents', exact: true }).click();
  assert.equal(await zone.getByLabel('Reasoning effort').inputValue(), 'high');
  await lab.restart();
  const config = await lab.get('agents');
  const assigned = config.profiles.find(p => p.name === 'Margin analyst');
  const spec = config.stages.find(s => s.id === 'spec');
  assert.equal(spec.agent_id, assigned.id);
  assert.equal(spec.effort, 'high');
  assert.equal(assigned.effort, undefined);
  assert.equal(spec.session_group, assigned.sessions[0]);
  assert.ok(!(await lab.request('agents', post({ stage: 'review', agent: assigned.id, group: spec.session_group }, config.revision))).ok);
  assert.equal(lab.calls().length, 0);
  await lab.authorize();
  await lab.send('start');
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  assert.equal(lab.calls()[0].effort, 'high');
});

for (const separate of [false, true]) {
  test('DV-300 · ' + (separate ? 'isolate' : 'continue') + ' the design conversation after specification', async t => {
    const lab = await agentProject(t, 'normal', false);
    let config = await lab.get('agents');
    async function save(change) {
      const result = await lab.request('agents', post(change, config.revision));
      assert.ok(result.ok, JSON.stringify(await result.clone().json()));
      config = await result.json();
    }
    const analyst = config.profiles.find(p => p.used_by.includes('spec'));
    await save({ copy: true, shared_author: true, agent: analyst.id,
      settings: { name: 'Author', markdown: '# Author', runner: 'codex', model: analyst.model, effort: 'default' } });
    const author = config.profiles.find(p => p.name === 'Author');
    await save({ stage: 'spec', agent: author.id, group: 'default' });
    if (separate) await save({ agent: author.id, add_session: true });
    const group = separate ? config.profiles.find(p => p.id === author.id).sessions[0] : 'default';
    await save({ stage: 'design', agent: author.id, group, effort: 'medium' });
    await lab.authorize();
    await lab.send('start');
    await lab.send('discuss');
    await lab.until(v => v.run.question);
    await lab.send('message', {text: 'Add an optional Proof label.'});
    await lab.until(v => v.changes.length);
    await lab.send('approveSpec');
    const design = await lab.until(v => v.stage === 'design' && v.changes.length);
    const attempts = design.run.live.attempts;
    assert.equal(attempts.at(-2).context === attempts.at(-1).context, !separate);
    assert.equal(lab.calls().at(-1).resume, !separate);
    assert.equal(lab.calls().at(-1).effort, 'medium');
  });
}

for (const separate of [false, true]) {
  test('DV-301 · move Test definition to the designer in ' + (separate ? 'another session by keyboard' : 'the same session by drag'), browserOptions, async t => {
    const lab = await agentProject(t, 'normal', false);
    const { browser } = await browserLab(t, 'IT-AGENT-DROP');
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.setDefaultTimeout(4500);
    await page.goto(lab.link());
    const openAgents = async () => {
      await page.getByRole('button', { name: 'Configuration', exact: true }).click();
      await page.getByRole('tab', { name: 'Agents', exact: true }).click();
    };
    await openAgents();
    const designer = page.getByRole('region', { name: 'Technical designer', exact: true });
    const target = designer.getByRole('group', { name: separate ? 'Session 2' : 'Session 1', exact: true });
    const handle = page.locator('[data-stage=test_definition] .drag-handle');
    if (separate) {
      await designer.getByRole('button', { name: 'New session' }).click();
      await target.waitFor();
      await handle.focus();
      await handle.press('Enter');
      await target.getByRole('button', { name: 'Place here' }).press('Enter');
    } else await handle.dragTo(target, { steps: 12 });
    await target.locator('[data-stage=test_definition]').waitFor();
    assert.equal(await page.getByRole('combobox', { name: 'Move stage' }).count(), 0);
    await page.getByRole('button', { name: 'Kanban', exact: true }).click();
    await openAgents();
    await target.locator('[data-stage=test_definition]').waitFor();
    await lab.restart();
    assert.equal(lab.calls().length, 0);
    await lab.authorize();
    await lab.send('start');
    await lab.send('discuss');
    await lab.until(v => v.run.question);
    await lab.send('message', { text: 'Add an optional Proof label.' });
    await lab.until(v => v.changes.length);
    await lab.send('approveSpec');
    await lab.until(v => v.stage === 'design' && v.changes.length);
    await lab.send('approveDesign');
    const v = await lab.until(v => v.run.live.attempts.some(a => a.stage === 'test_definition' && a.status === 'completed'));
    const design = v.run.live.attempts.find(a => a.stage === 'design');
    const tests = v.run.live.attempts.find(a => a.stage === 'test_definition');
    assert.equal(tests.profile, design.profile);
    assert.equal(tests.context === design.context, !separate);
    const call = lab.calls().find(a => a.stage === 'test_definition');
    assert.equal(call.resume, !separate);
    assert.match(call.input.stage_prompt, /focused checks/);
    assert.equal(call.input.designCommit, v.run.design);
  });
}
