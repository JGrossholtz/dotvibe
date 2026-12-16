import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discussionLab, waiting } from './discussion.mjs';
import { feature } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { runnerLab, until } from './runner.mjs';
import { publisher } from './publication.mjs';
import { newTicket, post, printLab } from './print-lab.mjs';
import { agentProject } from './workflow-runner.mjs';

const stage = (view, id) => view.stages.find(s => s.id === id);
const profile = (view, id) => view.profiles.find(p => p.id === id);
const assigned = (view, id) => profile(view, stage(view, id).agent_id);
const edit = { stage: 'spec', agent: 'analyst', prompt: 'Ask about page titles before proposing a change.',
  settings: { name: 'Print specialist', runner: 'codex', model: 'gpt-6.2-sol', effort: 'high',
    markdown: '# Print specialist\n\nUse the vocabulary of a print shop.\n' } };
const save = async (call, view, change) => {
  const response = await call('agents', post(change, view.revision));
  assert.equal(response.status, 200);
  return response.json();
};

test('DV-329 · save a prompt and a profile revision without overwriting earlier instructions', async t => {
  const lab = workerFixture(t);
  const old = feature(lab);
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  const call = (path, body) => p.viewer('/v1/' + path, body);
  const get = async () => {
    const response = await call('agents');
    assert.equal(response.status, 200);
    return response.json();
  };
  const existing = p.read('agents/spec.agent.md');
  const first = await get();
  assert.equal(first.scope, 'project');
  assert.equal(assigned(first, 'spec').markdown, existing);
  const before = lab.invoke(['workflow', 'show', '--ticket', old.id]);
  let view = await save(call, first, edit);
  assert.equal(view.has_draft, false);
  assert.equal((await call('agents', post(edit, first.revision))).status, 409);
  assert.equal(stage(view, 'spec').prompt, edit.prompt);
  const doc = assigned(view, 'spec');
  assert.match(doc.instructions, /^agents\/revisions\/[a-f0-9]{64}\.agent\.md$/);
  assert.equal(existsSync(p.file(doc.instructions)), true);
  assert.equal(p.read('agents/spec.agent.md'), existing);
  assert.equal((await get()).profiles.find(p => p.id === doc.id).markdown, edit.settings.markdown);
  view = await save(call, view, { stage: 'fix', agent: 'developer', session: 'self' });
  assert.equal(stage(view, 'fix').session_group, 'fix');
  view = await save(call, view, { stage: 'fix', agent: 'developer', session: 'dev' });
  assert.equal(stage(view, 'fix').session_group, stage(view, 'dev').session_group);
  assert.equal((await p.current()).has_draft, false);
  assert.ok((await p.current()).graph, 'saved prompts keep the workflow editable');
  assert.equal(p.read(doc.instructions), edit.settings.markdown);
  assert.equal(p.read('agents/spec.agent.md'), existing);
  assert.deepEqual(lab.invoke(['workflow', 'show', '--ticket', old.id]), before);
  const next = feature(lab, 'Print again');
  const after = lab.invoke(['workflow', 'show', '--ticket', next.id]);
  assert.equal(assigned(after, 'spec').effort, 'high');
  assert.equal(stage(after, 'spec').prompt, edit.prompt);
  assert.equal((await get()).has_draft, false);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-297 · retain every protected boundary, reject invalid settings and keep practice explicit', async t => {
  const offline = await printLab(t);
  const practice = await offline.get('agents');
  assert.equal(practice.scope, 'practice');
  assert.equal((await offline.request('agents', post(edit, practice.revision))).ok, false);
  const lab = await agentProject(t);
  const base = await lab.get('agents');
  const ordinary = await lab.connect(lab.ordinary());
  assert.equal((await ordinary('agents')).status, 403);
  assert.equal((await ordinary('agents', post(edit, base.revision))).status, 403);
  for (const change of [
    { ...edit, settings: { ...edit.settings, effort: 'extreme' } },
    { ...edit, settings: { ...edit.settings, model: 'unknown-model' } },
    { ...edit, settings: { ...edit.settings, markdown: 'sk-test123456789012345' } },
    { ...edit, settings: { ...edit.settings, path: '../worker.yaml' } },
    { ...edit, agent: 'reviewer' }, { ...edit, prompt: '  ' }, { ...edit, transitions: {} },
    { stage: 'review', agent: 'reviewer', session: 'self' },
    { stage: 'dev', agent: 'developer', session: 'test_definition' },
    { stage: 'human_validation', agent: 'developer', session: 'fresh' },
    { stage: 'global_test', prompt: 'Skip the check.' }, { stage: 'merge', agent: 'developer' }
  ]) {
    const response = await lab.request('agents', post(change, base.revision));
    assert.ok([400, 409, 422].includes(response.status), JSON.stringify(change) + ' ' + response.status);
  }
  assert.equal((await lab.get('agents')).revision, base.revision);
  assert.deepEqual(lab.calls(), []);
});

test('DV-297 · grant the reviewed settings, pin the session and use new defaults only for another discussion', async t => {
  const lab = await agentProject(t);
  const source = () => readFileSync(join(lab.repo, '.vibe/agents/index.yaml'), 'utf8');
  const before = source();
  const prepared = await lab.send('start');
  const base = await lab.get('agents');
  const body = post({ ...edit, copy: true }, base.revision);
  const first = await lab.request('agents', body);
  const view = await first.json();
  assert.equal(first.status, 200, view.message);
  assert.deepEqual(await (await lab.request('agents', body)).json(), view);
  const agent = assigned(view, 'spec');
  assert.notEqual(agent.id, 'analyst');
  assert.equal(agent.model, edit.settings.model);
  assert.equal(agent.effort, 'high');
  assert.equal(agent.markdown, edit.settings.markdown);
  assert.equal(stage(view, 'spec').prompt, edit.prompt);
  assert.equal(profile(view, 'analyst').model, 'gpt-6.3-astra');
  assert.equal((await lab.request(lab.route, post({ action: 'discuss' }, prepared.revision))).status, 409);
  assert.equal((await lab.request('agents', post(edit, base.revision))).status, 409);
  assert.equal(lab.calls().length, 0);
  await lab.restart();
  assert.equal(assigned(await lab.get('agents'), 'spec').id, agent.id);
  const grant = await lab.view();
  assert.equal(assigned(grant, 'spec').id, agent.id);
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  const [call] = lab.calls();
  assert.equal(call.model, 'gpt-6.2-sol');
  assert.equal(call.effort, 'high');
  assert.match(call.instructions, /vocabulary of a print shop/);
  assert.match(call.instructions, /Shared documentation guide/);
  assert.equal(call.input.stage_prompt, edit.prompt);
  const other = await save(lab.request, view, { stage: 'spec', agent: 'analyst', prompt: 'Describe a different page.' });
  assert.equal(assigned(other, 'spec').model, 'gpt-6.3-astra');
  await lab.restart();
  await lab.send('message', { text: 'Add a Proof title.' });
  const reply = await lab.until(v => v.changes.length);
  assert.equal(assigned(reply, 'spec').id, agent.id);
  assert.equal(lab.calls()[1].resume, true);
  assert.equal(lab.calls()[1].input.stage_prompt, edit.prompt);
  const next = await newTicket(lab, 'Start another discussion', 'What print options do I need?');
  assert.equal(assigned(await next.send('start'), 'spec').id, 'analyst');
  assert.equal(source(), before);
  assert.equal(lab.calls().length, 2);
});

test('DV-297 · start a new developer on return and continue that exact author for Human validation', async t => {
  const lab = await agentProject(t, 'finding');
  let view = await save(lab.request, await lab.get('agents'), {
    stage: 'dev', agent: 'developer', session: 'fresh', copy: true,
    prompt: 'Implement the approved title.', settings: { ...edit.settings, name: 'Print developer' }
  });
  assert.equal(assigned(view, 'dev').id, assigned(view, 'human_validation').id);
  await save(lab.request, view, { stage: 'human_validation', prompt: 'Guide my functional check.' });
  await lab.send('start');
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  await lab.send('message', { text: 'Add a Proof title.' });
  await lab.until(v => v.changes.length);
  await lab.send('approveSpec');
  await lab.until(v => v.stage === 'design' && v.changes.length);
  await lab.send('approveDesign');
  const end = await lab.until(v => v.run.showcase?.steps?.length);
  assert.equal(end.stage, 'human_validation');
  const attempts = end.run.live.attempts;
  const [first, second, help] = attempts.filter(a => a.role === 'developer');
  assert.equal(second.resumed, false);
  assert.notEqual(first.context, second.context);
  assert.equal(second.context, help.context);
  assert.equal(help.resumed, true);
  const calls = lab.calls();
  const developers = calls.filter(c => c.stage === 'dev');
  assert.ok(developers.every(c => c.input.stage_prompt === 'Implement the approved title.' && c.effort === 'high'));
  assert.equal(calls.at(-1).input.stage_prompt, 'Guide my functional check.');
  assert.equal(calls.at(-1).resume, true);
  assert.equal(calls.filter(c => c.stage === 'review').length, 2);
  for (const call of calls.filter(c => c.stage === 'review')) {
    assert.equal(call.ephemeral, true);
    assert.equal(call.resume, false);
    assert.doesNotMatch(JSON.stringify(call), /vocabulary of a print shop|Guide my functional check/);
  }
  assert.equal(end.run.integration, undefined);
});

test('DV-297 · reject a selected effort the advertised model does not support before sending a turn', async t => {
  const lab = await agentProject(t);
  await save(lab.request, await lab.get('agents'), { ...edit, settings: { ...edit.settings, effort: 'xhigh' } });
  await lab.send('start');
  await lab.authorize();
  await lab.send('discuss');
  const view = await lab.until(v => v.run.blocked);
  assert.match(view.run.blocked, /effort/i);
  assert.equal(lab.calls().length, 0);
});

test('DV-297 · ordinary ticket ask sends the published prompt and the selected reasoning effort', async t => {
  const lab = runnerLab(t, 'settings');
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  const call = (path, body) => p.viewer('/v1/' + path, body);
  const view = await (await call('agents')).json();
  await save(call, view, { ...edit, settings: { ...edit.settings, markdown: 'Spec instructions.', model: 'fixture-a' } });
  const { id } = lab;
  const ask = ['ticket', 'ask', id, '--text', 'Choose a paper size'];
  const review = lab.invoke(ask);
  assert.equal(review.effort, 'high');
  const accepted = lab.invoke([...ask, '--authorize', review.revision]);
  const result = await until({ runs: () => lab.invoke(['ticket', 'runs', id]) }, accepted.run_id);
  assert.equal(result.status, 'completed');
  assert.equal(result.effort, 'high');
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-329 · save defaults on an existing ticket and retain the original session after restart', async t => {
  const lab = await discussionLab(t, 'defaults');
  const get = async () => (await lab.viewer('/v1/agents')).json();
  const write = async suffix => save((path, body) => lab.viewer('/v1/' + path, body), await get(),
    { ...edit, prompt: 'Stage ' + suffix, settings: { ...edit.settings, model: 'fixture-a', effort: 'default',
      markdown: '# Spec instructions ' + suffix } });
  const old = lab.discuss();
  await write('one');
  assert.equal(lab.discuss(old.revision, 1).code, 'reviewChanged');
  assert.deepEqual(lab.inputs(), []);
  lab.start();
  const first = await lab.question();
  await write('two');
  await lab.disconnect();
  await lab.connect();
  await lab.submit(first, 'A4');
  await waiting(lab.read, s => s.messages.some(m => m.kind === 'proposal'));
  assert.deepEqual(lab.inputs().map(i => i.stage_prompt), ['Stage one','Stage one']);
  const check = await (await lab.viewer('/v1/tickets/' + lab.id + '/specification')).json();
  assert.equal(check.gate, 'awaiting_approval');
  assert.equal(stage(await get(), 'spec').prompt, 'Stage two');
});

test('DV-329 · agent save leaves an unrelated workflow edit pending', async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  await p.edit({kind:'stage', id:'fix', mode:'assisted', agent_id:'developer', session_policy:'fresh'});
  const call = (path, body) => p.viewer('/v1/' + path, body);
  const before = await (await call('agents')).json();
  const body = post(edit, before.revision);
  const first = await (await call('agents', body)).json();
  assert.deepEqual(await (await call('agents', body)).json(), first);
  assert.equal(stage(first,'fix').session_policy,'resume_if_compatible');
  assert.equal(stage(first,'spec').prompt,edit.prompt);
  const draft = await p.current();
  assert.equal(draft.conflict,false);
  assert.equal(stage(draft.workflow,'fix').session_policy,'fresh');
  assert.equal(stage(draft.workflow,'spec').prompt,edit.prompt);
  await p.publish(await p.preview());
  assert.equal(stage(await (await call('agents')).json(),'spec').prompt,edit.prompt);
});

test('DV-333 · new projects have four portable roles, a common guide and editable Markdown for each stage', async t => {
  const lab = workerFixture(t);
  const read = path => readFileSync(join(lab.knowledge, path), 'utf8');
  const template = path => readFileSync(join('templates', path), 'utf8');
  const first = lab.invoke(['workflow', 'show']);
  assert.deepEqual(first.profiles.map(p => p.name), ['Spec analyst', 'Developer', 'Reviewer', 'Integration and deployment manager']);
  assert.ok(first.profiles.every(p => !p.configured));
  assert.equal(first.profiles[0].guide, 'agents/agent.md');
  for (const p of first.profiles) assert.equal(read(p.instructions), template(p.instructions));
  for (const s of first.stages) {
    assert.equal(s.prompt_file, 'stages/' + s.id + '.md');
    assert.equal(s.prompt, template(s.prompt_file));
  }
  const server = await lab.start(['--offline']);
  const p = await publisher(lab, server);
  const call = (path, body) => p.viewer('/v1/' + path, body);
  const view = await (await call('agents')).json();
  assert.equal(view.guide.markdown, template('agents/agent.md'));
  const changed = await save(call, view, { guide: 'New shared guide.' });
  assert.equal(changed.guide.markdown, 'New shared guide.');
  assert.equal(read(changed.guide.path), 'New shared guide.');
  assert.equal(read('agents/agent.md'), template('agents/agent.md'));
  const next = await save(call, changed, { stage: 'validation', prompt: 'Check the candidate in the browser.' });
  const validation = stage(next, 'validation');
  assert.equal(validation.agent_id, null);
  assert.equal(read(validation.prompt_file), validation.prompt);
  assert.equal(validation.prompt, 'Check the candidate in the browser.');
  assert.deepEqual(validation.gates, stage(view, 'validation').gates);
  assert.equal((await call('agents', post({ guide: ' ' }, next.revision))).ok, false);
  assert.equal((await call('agents', post({ guide: 'Invalid', agent: 'developer' }, next.revision))).ok, false);
  lab.invoke(['stop']);
  await server.closed;
  lab.invoke(['init', '--apply']);
  assert.equal(read(lab.invoke(['workflow','show']).profiles[0].guide), 'New shared guide.');
  assert.equal(stage(lab.invoke(['workflow','show']), 'validation').prompt, validation.prompt);
});

test('DV-333 · a shared guide change affects only new sessions', async t => {
  const lab = await discussionLab(t, 'guide');
  const get = async () => (await lab.viewer('/v1/agents')).json();
  const write = async guide => save((path, body) => lab.viewer('/v1/' + path, body), await get(), { guide });
  await write('Explain outcomes to teachers.');
  const preview = lab.discuss();
  assert.ok(preview.files.includes((await get()).guide.path));
  lab.start();
  const first = await lab.question();
  await write('Explain outcomes to students.');
  await lab.disconnect();
  await lab.connect();
  await lab.submit(first, 'A4');
  await waiting(lab.read, s => s.messages.some(m => m.kind === 'proposal'));
  assert.equal((await get()).guide.markdown, 'Explain outcomes to students.');
  await lab.disconnect();
});

test('DV-333 · older projects can add missing defaults without replacing their prompts or bindings', async t => {
  const { writeFileSync } = await import('node:fs');
  const { parse, stringify } = await import('yaml');
  const lab = workerFixture(t);
  const old = (file, change) => {
    const path = join(lab.knowledge, file);
    const value = parse(readFileSync(path, 'utf8'));
    change(value);
    writeFileSync(path, stringify(value));
  };
  old('agents/index.yaml', registry => {
    delete registry.guide;
    registry.profiles.pop();
    registry.profiles[0].name = 'Custom product owner';
  });
  old('workflow.yaml', flow => {
    for (const stage of flow.stages) { delete stage.prompt_file; delete stage.assigned_agent; }
    flow.stages.find(s => s.id === 'spec').prompt = 'Preserve this project rule.';
  });
  const worker = await lab.start(['--offline']);
  const p = await publisher(lab, worker);
  const call = (path, body) => p.viewer('/v1/' + path, body);
  const before = await (await call('agents')).json();
  assert.ok(before.missingDefaults);
  const next = await save(call, before, { install_defaults: true });
  assert.equal(next.missingDefaults, false);
  assert.match(next.guide.markdown, /dotvibe/);
  assert.equal(stage(next, 'spec').prompt, 'Preserve this project rule.');
  assert.equal(assigned(next, 'spec').name, 'Custom product owner');
  assert.match(stage(next, 'design').prompt, /architecture/i);
  assert.equal(stage(next, 'merge').agent_id, null);
  assert.equal(profile(next, 'integration').runner, null);
  assert.equal((await p.edit({kind: 'guided_stages'})).has_draft, true);
  lab.invoke(['stop']);
  await worker.closed;
});
