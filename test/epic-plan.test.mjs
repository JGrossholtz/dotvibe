import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { changeTicket } from './pins.mjs';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { newTicket, post } from './print-lab.mjs';
import { agentProject } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

// DV-328 · inspect the policy actually sent to both provider fixtures.
function checkSplitPolicy(prompt) {
  assert.match(prompt, /goal[^.]*who benefits/i);
  assert.match(prompt, /acceptance[^.]*action[^.]*observable result/i);
  assert.match(prompt, /bug[^.]*regression check/i);
  assert.match(prompt, /regroup/i);
}

async function propose(lab) {
  const parent = await newTicket(lab, 'Print Suite Initiative', 'Build an entire print suite with a duplex preview and tray diagnostics.');
  await parent.send('start');
  await parent.send('discuss');
  await lab.until(() => lab.calls().length > 0);
  let snapshot;
  for (let i = 0; i < 80; i++) {
    snapshot = await parent.view();
    if (!snapshot.run.live.pending) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(snapshot.run.blocked, undefined, snapshot.run.blocked);
  return { parent, snapshot };
}

test('DV-306 · approve an exact epic plan once and preserve Git and the thread', async t => {
  const lab = await agentProject(t);
  const { parent, snapshot } = await propose(lab);
  const { children } = snapshot.epic_proposal;
  const b = await lab.board();
  const refs = lab.git(lab.repo, 'show-ref');
  const messageCount = snapshot.messages.length;
  assert.equal(b.tickets.find(t => t.id === parent.id).kind, 'task');
  assert.equal(snapshot.changes.length, 0);
  assert.deepEqual(children.map(child => child.key), ['INK-PREVIEW', 'INK-TRAY']);
  const command = plans => ({ action: 'reviewEpic', children: plans });
  assert.equal((await lab.request(parent.route, post({ action: 'approveEpic', children }, snapshot.revision))).status, 409);
  assert.equal((await lab.request(parent.route, post(command(children), 'f'.repeat(64)))).status, 409);
  const cycle = children.map((child, i) => ({ ...child, depends_on: [children[1 - i].key] }));
  assert.ok(!(await lab.request(parent.route, post(command(cycle), snapshot.revision))).ok);
  const ambiguous = children.map((child, i) => i === 0 ? { ...child, key: parent.id } : { ...child, depends_on: [parent.id] });
  const denied = await lab.request(parent.route, post(command(ambiguous), snapshot.revision));
  assert.equal(denied.status, 409);
  assert.equal((await denied.json()).code, 'epicAmbiguousRef');
  assert.equal((await lab.board()).tickets.length, b.tickets.length);
  await parent.send('reviewEpic', { children }, snapshot.revision);
  const design = await waiting(parent.view, v => v.epic_proposal || v.run.blocked);
  assert.equal(design.stage, 'design');
  assert.deepEqual(design.epic_proposal?.children, children, design.run.blocked);
  assert.equal((await lab.board()).tickets.length, b.tickets.length);
  const approval = post({ action: 'approveEpic', children }, design.revision, 'one-approval');
  const first = await lab.request(parent.route, approval);
  assert.equal(first.status, 200, await first.clone().text());
  const receipt = await first.json();
  await lab.restart();
  assert.deepEqual(await (await lab.request(parent.route, approval)).json(), receipt);
  const after = await lab.board();
  assert.equal(after.tickets.find(t => t.id === parent.id).kind, 'epic');
  const linked = after.tickets.filter(t => t.parent === parent.id);
  assert.equal(linked.length, 2);
  assert.deepEqual(linked.map(t => t.title).sort(), children.map(t => t.title).sort());
  const preview = linked.find(t => t.title === 'Preview duplex output');
  const tray = linked.find(t => t.title === 'Report unavailable trays');
  assert.deepEqual(tray.depends_on, [preview.id]);
  assert.ok(linked.every(t => t.stage === 'backlog' && t.source.target_branch === 'main' && t.source.work_branch === null));
  assert.equal(lab.git(lab.repo, 'show-ref'), refs);
  assert.ok((await parent.view()).messages.length >= messageCount);
});

test('DV-306 · find the approved children by epic name in the backlog and ticket search', browserOptions, async t => {
  const lab = await agentProject(t);
  const { parent } = await propose(lab);
  const { browser } = await browserLab(t, 'IT-EPIC-PLAN');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7500);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.link());
  const card = page.locator('[data-ticket-id="' + parent.id + '"]');
  await card.click();
  await button('Review epic plan').click();
  await page.getByLabel('Child 1 title').fill('Review duplex sheets');
  await page.getByLabel('Epic color').selectOption('lavender');
  await button('Send to Architecture').click();
  await button('Review epic plan').click();
  assert.equal(await page.getByLabel('Child 1 title').inputValue(), 'Review duplex sheets');
  assert.equal(await page.getByLabel('Epic color').inputValue(), 'lavender');
  await button('Add technical task').click();
  await page.getByLabel('Child 3 title').fill('Prepare the shared contract');
  await button('Remove technical task').click();
  await button('Convert to epic and create tickets').click();
  await card.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.columns [data-ticket-id="' + parent.id + '"]').count(), 0);
  const family = page.locator('.columns .card[data-epic-color="lavender"]');
  await family.first().waitFor({ state: 'attached' });
  assert.equal(await family.count(), 2);
  assert.deepEqual(await family.evaluateAll(cards => cards.map(card => getComputedStyle(card).backgroundColor)),
    ['rgb(239, 233, 250)', 'rgb(239, 233, 250)']);
  assert.notEqual(await page.locator('.columns .card:not([data-epic-color])').first().evaluate(card => getComputedStyle(card).backgroundColor),
    'rgb(239, 233, 250)');
  const child = family.getByText('Review duplex sheets', { exact: true });
  const color = await child.evaluate(node => getComputedStyle(node.closest('.card')).backgroundColor);
  await child.click();
  const header = page.getByRole('dialog', { name: 'Review duplex sheets' }).locator('.print-heading');
  await header.getByText('#epic Print Suite Initiative', { exact: true }).waitFor();
  assert.equal(await header.evaluate(node => getComputedStyle(node).backgroundColor), color);
  await page.setViewportSize({ width: 390, height: 820 });
  assert.equal(await header.evaluate(node => node.scrollWidth <= node.clientWidth), true);
  await button('Close dialog').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await family.first().waitFor({ state: 'attached' });
  assert.equal(await family.count(), 2);
  await button('Backlog').click();
  const search = page.getByRole('searchbox', { name: 'Search tickets' });
  await search.fill('Print Suite Initiative');
  await page.locator('.rows .card').getByText('Review duplex sheets', { exact: true }).waitFor();
  assert.equal(await page.locator('.rows .card').getByText('#epic Print Suite Initiative', { exact: true }).count(), 2);
  await button('All tickets').click();
  await search.fill('Print Suite Initiative');
  await page.locator('.rows .card').getByText('Report unavailable trays', { exact: true }).waitFor();
  assert.equal(await page.locator('.rows .card').getByText('#epic Print Suite Initiative', { exact: true }).count(), 2);
});

test('DV-315 · review starts in the chat and the analyst can revise the breakdown before conversion', browserOptions, async t => {
  const lab = await agentProject(t, 'epic-dialogue');
  const { parent } = await propose(lab);
  const { browser } = await browserLab(t, 'IT-EPIC-DIALOGUE');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.link());
  await page.locator('[data-ticket-id="' + parent.id + '"]').click();
  const log = page.getByRole('log');
  const outline = log.getByRole('region', { name: 'Proposed tickets' });
  await outline.getByText('Preview duplex output', { exact: true }).waitFor();
  await outline.getByText('Print operators can spot reversed pages before printing.', { exact: true }).waitFor();
  await outline.getByText('Depends on Preview duplex output', { exact: true }).waitFor();
  assert.match(lab.calls().at(-1).input.scope_triage, /trade-off/);
  checkSplitPolicy(lab.calls().at(-1).input.scope_triage);
  const chat = page.locator('.print-compose textarea');
  await chat.fill('Prioritize tray warnings first and remove the preview dependency.');
  await page.getByRole('button', { name: 'Send to analyst' }).click();
  await log.getByText('Start with tray warnings because they prevent failed jobs. Preview can follow independently.').waitFor();
  const revised = await parent.view();
  assert.equal(revised.epic_proposal.children[0].title, 'Report unavailable trays');
  assert.deepEqual(revised.epic_proposal.children[0].depends_on, []);
  assert.equal(lab.calls().at(-1).resume, true);
  assert.equal((await lab.board()).tickets.find(t => t.id === parent.id).kind, 'task');
  await page.getByRole('button', { name: 'Review epic plan', exact: true }).click();
  assert.equal(await page.getByLabel('Child 1 title').inputValue(), 'Report unavailable trays');
});

test('DV-306 · an ordinary Spec plan becomes a linked feature and bug only after the owner confirms', linux, async t => {
  const lab = await discussionLab(t, 'epic');
  lab.start();
  await waiting(lab.read, thread => thread.messages.some(message => message.text.startsWith('EPIC PLAN\n')));
  const route = '/v1/tickets/' + lab.id;
  const snapshot = await (await lab.viewer(route + '/specification')).json();
  assert.equal(snapshot.gate, 'awaiting_approval');
  assert.equal(snapshot.latest.proposal, null);
  const disallowed = await lab.viewer(route + '/specification/approve',
    post({ decision: 'approve', proposal: snapshot.latest.id }, snapshot.latest.revision));
  assert.equal(disallowed.status, 409);
  const children = snapshot.latest.epic.children;
  checkSplitPolicy(lab.inputs()[0].scope_triage);
  assert.equal((await lab.viewer(route + '/epic-plan', post({ children }, snapshot.latest.revision))).status, 409);
  const handoff = post({ action: 'reviewEpic', children }, snapshot.latest.revision);
  const response = await lab.viewer(route + '/epic-plan', handoff);
  assert.equal(response.status, 200, await response.clone().text());
  const reviewed = await response.json();
  assert.deepEqual(await (await lab.viewer(route + '/epic-plan', handoff)).json(), reviewed);
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'design');
  const command = post({ children }, reviewed.revision);
  const approved = await lab.viewer(route + '/epic-plan', command);
  assert.equal(approved.status, 200, await approved.clone().text());
  const receipt = await approved.json();
  assert.deepEqual(await (await lab.viewer(route + '/epic-plan', command)).json(), receipt);
  const [feature, bug] = receipt.children.map(id => lab.invoke(['ticket', 'show', id]));
  for (const [i, child] of children.entries()) {
    const markdown = readFileSync(join(lab.repo, '.vibe/tickets', receipt.children[i], 'ticket.md'), 'utf8');
    assert.ok(markdown.includes(child.goal + '\n\n## Acceptance criteria\n\n' + child.acceptance));
  }
  assert.equal(feature.type, 'feature');
  assert.equal(bug.type, 'bug');
  assert.deepEqual(bug.depends_on, [feature.id]);
  assert.equal(bug.parent, lab.id);
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).kind, 'epic');
});

async function technicalPlan(lab) {
  const { parent, snapshot } = await propose(lab);
  const functional = snapshot.epic_proposal.children;
  await parent.send('reviewEpic', { children: functional, color: 'sage' });
  const plan = await waiting(parent.view, v => v.epic_proposal || v.run.blocked);
  assert.equal(plan.run.blocked, undefined, plan.run.blocked);
  assert.deepEqual(lab.calls().at(-1).input.epic_plan, functional);
  assert.equal(plan.changes.length, 0);
  assert.equal(plan.stage, 'design');
  return { parent, plan };
}

test('DV-317 · review shared work in Architecture before approving one complete plan', async t => {
  const lab = await agentProject(t, 'technical');
  const { parent, plan } = await technicalPlan(lab);
  const before = (await lab.board()).tickets.length;
  const original = plan.epic_proposal.children;
  await parent.send('message', { text: 'Which tests use this shared work?' });
  const current = await waiting(parent.view, v => v.epic_proposal || v.run.blocked);
  assert.equal(lab.calls().at(-1).resume, true);
  assert.match(current.epic_proposal.summary, /both checks/);
  const children = current.epic_proposal.children;
  assert.equal(children[2].type, 'technical');
  assert.deepEqual(children[0].depends_on, ['PROOF']);
  const attempt = (children, revision = current.revision) =>
    lab.request(parent.route, post({ action: 'approveEpic', children }, revision));
  assert.equal((await attempt(original, plan.revision)).status, 409);
  assert.ok(!(await attempt([{ ...children[0], title: 'Scope creep' }, ...children.slice(1)])).ok);
  assert.ok(!(await attempt([...children.slice(0, 2), { ...children[2], depends_on: ['INK-TRAY'] }])).ok);
  assert.equal((await lab.board()).tickets.length, before);
  const result = await attempt(children);
  assert.equal(result.status, 200, await result.clone().text());
  const tickets = (await lab.board()).tickets;
  const shared = tickets.find(t => t.parent === parent.id && t.type === 'technical');
  assert.equal(shared.epic.color, 'sage');
  assert.deepEqual(tickets.find(t => t.parent === parent.id && t.title === children[0].title).depends_on, [shared.id]);
  assert.equal((await parent.view()).tracking, true);
});

test('DV-317 · start approved technical scope in Architecture and release its consumer only on an integrated base', async t => {
  const lab = await agentProject(t, 'technical');
  const { parent, plan } = await technicalPlan(lab);
  const approved = await lab.request(parent.route, post({ action: 'approveEpic', children: plan.epic_proposal.children }, plan.revision));
  assert.equal(approved.status, 200);
  const { children } = await approved.json();
  const consumer = lab.ticket(children[0]);
  const technical = lab.ticket(children[2]);
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  const blocked = await consumer.view();
  assert.deepEqual(blocked.entry.blockers.map(ticket => ticket.id), [technical.id]);
  assert.equal((await lab.request(consumer.route, post({ action: 'start' }, blocked.revision))).status, 409);
  assert.equal((await technical.view()).entry.direct, true);
  await lab.restart();
  const started = await technical.send('start', { auto_discuss: true });
  assert.equal(started.stage, 'design');
  const draft = await waiting(technical.view, v => v.changes.length || v.run.blocked);
  assert.equal(draft.run.blocked, undefined, draft.run.blocked);
  assert.equal(draft.run.spec, undefined);
  assert.equal(draft.run.head, base);
  assert.match(lab.calls().at(-1).input.criteria, /third argument Proof adds a title/);
  await technical.send('approveDesign');
  const ready = await waiting(technical.view, v => v.run.blocked || (v.stage === 'human_validation' && !v.run.live.pending), 30000);
  assert.equal(ready.run.blocked, undefined, ready.run.blocked);
  assert.equal(ready.stage, 'human_validation');
  const calls = lab.calls().slice(2);
  assert.deepEqual(calls.map(c => c.stage), ['design', 'test_definition', 'dev', 'review', 'human_validation']);
  for (const call of calls.slice(0, -1)) assert.match(call.input.criteria, /third argument Proof adds a title/);
  assert.equal(lab.git(lab.repo, 'rev-parse', ready.run.design + '^'), base);
  assert.doesNotMatch(lab.git(lab.repo, 'log', '--format=%B', base + '..' + ready.run.head), /undefined|Spec-Commit:/);
  await technical.send('validate');
  assert.equal((await consumer.view()).entry.blockers.length, 1);
  await technical.send('merge');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), ready.run.head);
  assert.deepEqual((await consumer.view()).entry.blockers, []);
  lab.git(lab.repo, 'update-ref', 'refs/heads/main', base, ready.run.head);
  const wrongBase = await consumer.view();
  assert.equal(wrongBase.entry.blockers.length, 1);
  assert.equal((await lab.request(consumer.route, post({ action: 'start' }, wrongBase.revision))).status, 409);
  lab.git(lab.repo, 'update-ref', 'refs/heads/main', ready.run.head, base);
  const entered = await consumer.send('start');
  assert.equal(entered.stage, 'spec');
  assert.equal(entered.run.base, ready.run.head);
});

test('DV-317 · a standalone technical ticket needs a Spec decision', async t => {
  const lab = await agentProject(t);
  const result = await lab.request('tickets', post({ title: 'Assess a new storage model', description: 'Unreviewed',
    type: 'technical', priority: 'P1', branch: 'main' }, (await lab.board()).revision));
  assert.equal(result.status, 201);
  const standalone = lab.ticket((await result.json()).id);
  assert.equal((await standalone.view()).entry.direct, false);
  assert.equal((await standalone.send('start')).stage, 'spec');
});

test('DV-317 · the ticket shows a named prerequisite and opens that technical task in Architecture', browserOptions, async t => {
  const lab = await agentProject(t, 'technical');
  const { parent } = await technicalPlan(lab);
  const { browser } = await browserLab(t, 'IT-EPIC-TECHNICAL');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(9000);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.link());
  await page.locator('[data-ticket-id="' + parent.id + '"]').click();
  await page.getByRole('log').getByText('Depends on Share a Proof label', { exact: true }).waitFor();
  await button('Review epic plan').click();
  await button('Convert to epic and create tickets').click();
  await page.locator('.columns .card').getByText('Preview duplex output', { exact: true }).click();
  await page.getByText('Waiting for integration', { exact: true }).waitFor();
  assert.equal(await button('Start specification').count(), 0);
  await button('Share a Proof label').click();
  await button('Start architecture').click();
  await page.getByRole('log').getByText('Keep the change in the renderer.', { exact: true }).waitFor();
  assert.equal(lab.calls().at(-1).stage, 'design');
});

test('DV-317 · complete a manual Architecture review in a standard project', { skip: linux.skip || browserOptions.skip }, async t => {
  const lab = await discussionLab(t, 'epic');
  lab.start();
  await waiting(lab.read, thread => thread.messages.some(message => message.text.startsWith('EPIC PLAN\n')));
  const { browser } = await browserLab(t, 'IT-EPIC-MANUAL');
  const page = await browser.newPage({ viewport: { width: 1370, height: 900 } });
  page.setDefaultTimeout(7500);
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.invoke(['view']).url);
  await page.locator('[data-ticket-id="' + lab.id + '"]').click();
  await button('Review epic plan').click();
  await button('Send to Architecture').click();
  await button('Review epic plan').click();
  await button('Add technical task').click();
  await page.getByLabel('Child 3 title').fill('Prepare the shared contract');
  await page.getByLabel('Child 3 Goal').fill('Let both pages read defaults.');
  await page.getByLabel('Child 3 Acceptance criteria').fill('Old preferences remain readable.');
  await button('Convert to epic and create tickets').click();
  await page.locator('.columns .card').getByText('Prepare the shared contract', { exact: true }).click();
  await button('Start architecture').click();
  await waiting(async () => lab.invoke(['ticket', 'list']), list =>
    list.some(item => item.title === 'Prepare the shared contract' && item.stage === 'design' && item.status === 'manual'));
  assert.equal(lab.inputs().length, 1);
});

test('DV-317 · scheduling edits retain technical approval while a rewritten goal requires Spec', async t => {
  const lab = await agentProject(t, 'technical');
  const { parent, plan } = await technicalPlan(lab);
  const approved = await lab.request(parent.route, post({ action: 'approveEpic', children: plan.epic_proposal.children }, plan.revision));
  assert.equal(approved.status, 200);
  const { children } = await approved.json();
  const task = lab.ticket(children[2]);
  const ticket = join(lab.repo, '.vibe/tickets', task.id, 'ticket.md');
  changeTicket({ ticket }, { priority: 'P2' });
  assert.equal((await task.view()).entry.direct, true);
  changeTicket({ ticket }, { title: 'Replace the whole application' });
  assert.equal((await task.view()).entry.direct, false);
  assert.equal((await task.send('start')).stage, 'spec');
});
