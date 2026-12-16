import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';

// A protocol peer for local transport tests only. Never supply credentials or an online service.
function fixturePeer(mode) {
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  if (process.argv[2] === '--version') {
    console.log('codex-cli 0.145.0-fixture');
    process.exit(0);
  }
  assert.deepEqual(process.argv.slice(2, 4), ['app-server', '--stdio']);
  for (const flag of ['apps', 'hooks', 'shell_tool', 'multi_agent', 'plugins']) {
    assert.equal(process.argv[process.argv.indexOf(flag) - 1], '--disable');
  }
  assert.equal(process.cwd(), '/workspace');
  if (mode === 'sandbox') assert.equal(fs.readFileSync('button.txt','utf8'),'held=repeat\n');
  else assert.deepEqual(fs.readdirSync('.'), []);
  assert.equal(process.env.CODEX_HOME, '/private/codex');
  assert.equal(process.env.OPENAI_API_KEY, undefined);
  assert.equal(process.env.DOTVIBE_HOME, undefined);
  assert.ok(Object.keys(require('node:os').networkInterfaces()).every(n => n === 'lo'));
  if (mode === 'reuse') {
    const file = '/private/codex/auth.json';
    assert.equal(fs.readFileSync(file, 'utf8'), 'synthetic-login');
    assert.throws(() => fs.writeFileSync(file, 'new login'));
    assert.equal(fs.existsSync('/private/codex/config.toml'), false);
    assert.equal(fs.existsSync('/private/codex/other'), false);
  }
  const emit = obj => console.log(JSON.stringify(obj));
  let handle = 'fixture-private-thread-id';
  const turn = 'fixture-private-turn-id';
  let initialized = false;
  let sourceResult;
  let discussion = false;
  let continuing = false;
  const model = ['pages', 'wait-astra'].includes(mode) ? 'gpt-6.3-astra' : mode === 'sol' ? 'gpt-6.2-sol' : 'fixture-a';
  const event = (method, fields) => emit({ method, params: { threadId: handle, turnId: turn, ...fields } });
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { method, params, id, result: replyData } = JSON.parse(line);
    if (sourceResult && replyData) return sourceResult(replyData);
    const reply = result => emit({ id, result });
    if (method === 'initialize') {
      assert.equal(params.clientInfo.name, 'dotvibe');
      return reply({ userAgent: 'codex-cli/0.145.0-fixture' });
    }
    if (method === 'initialized') { initialized = true; return; }
    assert.ok(initialized);
    if (method === 'account/read') return reply({ requiresOpenaiAuth: true,
      account: mode === 'unsigned' ? null : { type: 'chatgpt', email: 'private-test@example.test' } });
    if (method === 'model/list') {
      if (mode === 'hidden') return reply({ data: [{ id: 'fixture-a', model: 'fixture-a', hidden: true }] });
      if (mode === 'cycle') return reply({ data: [], nextCursor: 'loop' });
      if (['pages', 'sol', 'catalog', 'wait-astra'].includes(mode)) {
        if (!params.cursor) return reply({ data: [
          { id: 'gpt-6.3-astra', model: 'gpt-5.6-luna', isDefault: true },
          { id: 'hidden', model: 'private-test', hidden: true }
        ], nextCursor: 'private-cursor' });
        assert.equal(params.cursor, 'private-cursor');
        assert.equal(params.includeHidden, false);
        return reply({ data: [{ model: 'gpt-6.2-sol' }, { model: 'gpt-6.3-astra' }, { model: 'gpt-6.2-sol' }] });
      }
      return reply({ data: [{ id: 'm1', model: mode === 'unknown' ? 'unknown' : 'fixture-a',
        supportedReasoningEfforts: [{ reasoningEffort: 'high' }] }] });
    }
    assert.notEqual(mode, 'catalog', 'Discovery cannot start a thread or turn');
    if (method === 'thread/start' || method === 'thread/resume') {
      if (mode === 'sandbox') {
        assert.match(params.developerInstructions,/workspace_shell/);
        assert.match(params.developerInstructions,/100 words/);
        assert.ok(params.dynamicTools.some(t=>t.name==='workspace_shell'));
      }
      if (mode === 'source') assert.ok(params.dynamicTools.some(t => t.name === 'read_source'));
      continuing = method === 'thread/resume';
      discussion = continuing || params.ephemeral === false;
      if (discussion) {
        const generation = '/private/codex/fixture-generation';
        const number = fs.existsSync(generation) ? Number(fs.readFileSync(generation, 'utf8')) : 0;
        const selected = continuing ? number : number + 1;
        handle += '-' + selected;
        if (mode === 'queue' && continuing) handle = params.threadId;
        if (!continuing) fs.writeFileSync(generation, String(selected));
      }
      if (continuing && mode === 'expired') return emit({ id, error: { code: -32600, message: 'private-test-expired' } });
      assert.equal(params.model, model);
      assert.equal(params.modelProvider, 'openai');
      assert.equal(params.sandbox, 'read-only');
      assert.equal(params.approvalPolicy, 'never');
      if (continuing) {
        assert.equal(params.threadId, handle);
        assert.equal(params.developerInstructions, undefined);
        assert.equal(params.ephemeral, undefined);
      } else {
        assert.equal(params.ephemeral, !discussion);
        if (mode === 'guide') assert.match(params.developerInstructions, /Explain outcomes to teachers/);
        if (mode === 'review-source') {
          assert.equal(params.ephemeral,true);
          assert.deepEqual(params.dynamicTools.map(t => t.name),['project_files','read_source']);
          assert.match(params.developerInstructions,/Review instructions/);
          assert.doesNotMatch(params.developerInstructions,/Dev instructions/);
        } else assert.match(params.developerInstructions, mode === 'implementation' ? /Dev instructions/ : /Spec instructions/);
        assert.match(params.developerInstructions, /Ticket instructions/);
      }
      return reply({ thread: { id: continuing && mode === 'foreign' ? 'different-thread' : handle,
          ephemeral: !discussion, modelProvider: 'openai', cwd: '/workspace',
          model: mode === 'mismatch' ? 'different-model' : undefined },
        sandbox: { type: mode === 'scope' ? 'workspaceWrite' : 'readOnly', networkAccess: false }, cwd: '/workspace',
        instructionSources: mode === 'injected' ? ['other.md'] : [], approvalPolicy: 'never',
        model: mode === 'different' ? 'other' : params.model, modelProvider: 'openai' });
    }
    if (method === 'turn/interrupt') {
      assert.equal(params.threadId, handle);
      assert.equal(params.turnId, turn);
      reply({});
      event('turn/completed', { turn: { id: turn, status: 'interrupted', items: [] } });
      return;
    }
    assert.equal(method, 'turn/start');
    assert.equal(params.model, model);
    assert.equal(params.threadId, handle);
    assert.deepEqual(params.sandboxPolicy, { type: 'readOnly', networkAccess: false });
    assert.equal(params.approvalPolicy, 'never');
    assert.equal(params.outputSchema.additionalProperties, false);
    assert.equal(params.input.length, 1);
    if (mode === 'settings') {
      assert.equal(params.effort, 'high');
      assert.match(params.input[0].text, /Ask about page titles/);
    }
    const drafting = !discussion && params.input[0].text.startsWith('{');
    if (drafting) {
      const draft = JSON.parse(params.input[0].text);
      assert.match(draft.purpose, /requirement/i);
      assert.equal(draft.request, 'Suggest a requirement for the print preview.');
      assert.equal(draft.observations.length, 1);
      assert.equal(draft.observations[0].text, 'A4 fits with 15 mm margins.');
      assert.doesNotMatch(params.input[0].text, /Other measurement|artifact|worktree|Do not forward/);
    } else if (!discussion) assert.match(params.input[0].text, /Choose a paper size/);
    const running = { id: turn, status: 'inProgress', items: [] };
    reply({ turn: running });
    event('turn/started', { turn: running });
    console.error('fixture-native-error');
    event('item/agentMessage/delta', { delta: 'fixture-private-delta' });
    if (params.input[0].text.includes('Read-only advice.')) {
      assert.equal(continuing, true);
      assert.match(params.input[0].text, /Assess page size/);
      assert.deepEqual(params.outputSchema.properties.kind.enum, ['message']);
      event('item/completed', { item: { type: 'agentMessage', text: JSON.stringify({
        kind: 'message', text: 'Check Letter paper.', suggestions: []
      }) } });
      return event('turn/completed', { turn: { id: turn, status: 'completed', items: [] } });
    }
    if (mode === 'implementation') {
      assert.equal(discussion, true);
      assert.deepEqual(params.outputSchema.properties.kind.enum, ['message']);
      fs.appendFileSync('/private/codex/dev-requests.ndjson', JSON.stringify({
        method: continuing ? 'resume' : 'start', input: JSON.parse(params.input[0].text)
      }) + '\n');
    } else if (discussion) {
      const file = '/private/codex/fixture-inputs.ndjson';
      const input = JSON.parse(params.input[0].text);
      if (mode === 'guide') assert.match(input.stage_prompt, /observable/);
      assert.equal(input.mode, continuing ? 'resume' : 'fresh');
      if (continuing) {
        assert.equal(input.request, undefined);
        assert.ok(input.changes.some(c => c.kind === 'answer' || c.kind === 'correction'));
      }
      fs.appendFileSync(file, JSON.stringify(input) + '\n');
      const history = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line))
        .filter(turn => turn.ticket === input.ticket && turn.visit === input.visit && turn.context === input.context);
      if (mode === 'queue') {
        const first = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line))
          .filter(turn => turn.mode === 'fresh');
        const index = first.findIndex(turn => turn.ticket === input.ticket && turn.context === input.context);
        assert.equal(handle, 'fixture-private-thread-id-' + (index + 1));
      }
      const count = history.length;
      if (mode === 'wait') return;
      const option = ['defaults', 'guide'].includes(mode) && count > 1 ? undefined : mode === 'long-chat' && count <= 12 ? 'Question ' + count + '?' :
        ['Paper size?', 'Orientation?', 'Margins?'][count - 1];
      const result = option ? { kind: 'question', text: option, suggestions: ['Default', 'Custom'] }
        : { kind: 'proposal', text: 'Use the requested size, orientation and margins.', suggestions: [] };
      if (['draft', 'draft-slow'].includes(mode) && count >= 3) {
        const session = history.slice(history.findLastIndex(turn => turn.mode === 'fresh'));
        let choice = session[0].recovery?.decisions[0]?.answer;
        for (const change of session.flatMap(turn => turn.changes)) {
          if ((!choice && change.kind === 'answer') || (choice && change.corrects === choice.id)) choice = change;
        }
        const size = choice.text;
        Object.assign(result, { kind: 'proposal', text: 'Use ' + size + ' paper.', suggestions: [] });
      }
      if (mode === 'edit') {
        sourceResult = reply => {
          assert.equal(reply.success,true,JSON.stringify(reply));
          event('item/completed', {item:{type:'dynamicToolCall',tool:'edit_specification'}});
          event('item/completed', {item:{type:'agentMessage',text:JSON.stringify({kind:'proposal',
            text:'Stop repeating on release.',suggestions:[],...(params.outputSchema.properties.branch_name && {branch_name:'button'})})}});
          event('turn/completed',{ turn:{id:turn,status:'completed',items:[]} });
        };
        return emit({id:42,method:'item/tool/call',params:{threadId:handle,turnId:turn,callId:'edit',
          tool:'edit_specification', arguments:{path:'.vibe/docs/specs/button.md',before:'Repeat while held.',after:'Stop on release.'}}});
      }
      if (mode === 'source' || mode === 'sandbox') {
        if (mode==='source') assert.equal(input.request.type, 'bug');
        sourceResult = reply => {
          assert.equal(reply.success,true);
          assert.equal(JSON.parse(reply.contentItems[0].text).text,'held=repeat\n');
          event('item/completed', {item:{type:'dynamicToolCall',tool:'read_source'}});
          event('item/completed', {item:{type:'agentMessage',text:JSON.stringify({kind:'proposal',
            text:'Read button behavior.',suggestions:[],...(params.outputSchema.properties.branch_name && {branch_name:'button'})})}});
          event('turn/completed',{ turn:{id:turn,status:'completed',items:[]} });
        };
        return emit({id:42,method:'item/tool/call',params:{threadId:handle,turnId:turn,callId:'lookup',
          tool:'read_source', arguments:{path:'button.txt'}}});
      }
      if (mode === 'epic') {
        assert.match(input.scope_triage, /independently testable/);
        Object.assign(result, { kind: 'proposal', suggestions: [], text: 'EPIC PLAN\n' + JSON.stringify({
          summary: 'Ship the tray and page preview independently.',
          children: [
            { key: 'PREVIEW', title: 'Preview duplex output', goal: 'Print operators can spot reversed pages before printing.', acceptance: 'Preview a two-page job and verify both sides appear in order.', type: 'feature' },
            { key: 'TRAY', title: 'Report unavailable trays', goal: 'An unavailable tray currently appears selectable.', acceptance: 'Open the tray list with a tray offline and verify it cannot be selected.', type: 'bug', depends_on: ['PREVIEW'] }
          ]
        }) });
      }
      if (params.outputSchema.required.includes('branch_name')) {
        assert.match(input.branch_naming, /30 characters/);
        result.branch_name = 'answer-paper-size';
      }
      if (mode === 'private-result') result.suggestions.push(handle);
      if (mode === 'overlong') result.suggestions.push('a'.repeat(241));
      if (mode === 'unstructured') result.kind = 'message';
      if (mode === 'decision') result.approved = true;
      const done = () => {
        event('item/completed', { item: { type: 'agentMessage', id: 'output', phase: 'final_answer', text: JSON.stringify(result) } });
        event('turn/completed', { turn: { id: turn, status: 'completed', items: [] } });
      };
      if ((mode === 'slow' && count === 2) || (mode === 'draft-slow' && input.revises)) setTimeout(done, 1800);
      else done();
      return;
    }
    if (mode === 'wait' || mode === 'wait-astra') return;
    if (mode === 'reroute') event('model/rerouted', { fromModel: 'fixture-a', toModel: 'other' });
    if (mode === 'malformed') return console.log('{not json');
    if (mode === 'tool') return emit({ id: 1000, method: 'item/commandExecution/requestApproval', params: {} });
    const text = JSON.stringify({ kind: mode === 'question' ? 'question' : 'message',
      text: drafting ? '## REQ-PRINT-002 — Margins\n\nKeep a 15 mm margin on A4.'
        : ['leak', 'encoded'].includes(mode) ? handle : 'Use US Letter.', suggestions: [],
      ...(mode === 'unauthorized' ? { approved: true } : {}) }).replace('fixture-', mode === 'encoded' ? '\\u0066ixture-' : 'fixture-');
    event('item/completed', { item: { type: 'agentMessage', id: 'result', phase: 'final_answer', text } });
    event('turn/completed', { turn: { id: mode === 'wrong' ? 'other' : turn, status: 'completed', items: [] } });
  });
}

export function runnerLab(t, mode = 'good', model = 'fixture-a') {
  const lab = workerFixture(t);
  const { home, knowledge, invoke, root } = lab;
  const registry = join(knowledge, 'agents/index.yaml');
  const profiles = parse(readFileSync(registry, 'utf8'));
  Object.assign(profiles.profiles[0], { runner: 'codex', provider: 'openai', model });
  writeFileSync(registry, stringify(profiles));
  const { id } = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Choose a paper size', '--branch', 'main']);
  const workspace = invoke(['ticket', 'open', id]);
  const ticket = join(knowledge, 'tickets', id, 'ticket.md');
  const executable = join(root, 'protocol-peer');
  const install = scenario => {
    writeFileSync(executable, '#!/usr/bin/node\n(' + fixturePeer.toString() + ')(' + JSON.stringify(scenario) + ');\n');
    chmodSync(executable, 0o700);
  };
  install(mode);
  const settings = join(home, 'worker.yaml');
  const data = parse(readFileSync(settings, 'utf8'));
  data.runners = { codex: { enabled: true, executable, models: [model], allow_network: false } };
  const save = () => writeFileSync(settings, stringify(data));
  save();
  const ask = (grant, status = 0, prompt = 'Choose a paper size') => invoke(
    ['ticket', 'ask', id, '--text', prompt, ...(grant ? ['--authorize', grant] : [])], status);
  const runs = () => invoke(['ticket', 'runs', id]);
  const stop = run => invoke(['ticket', 'cancel', id, '--run', run]);
  const route = '/v1/tickets/' + id + '/turns';
  return { ...lab, registry, id, ticket, workspace, settings, data, install, save, ask, runs, stop, route };
}

export async function until(lab, runId, predicate = r => r.finished_at) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    const record = lab.runs().find(r => r.run_id === runId);
    if (record && predicate(record)) return record;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw new Error('No matching turn state');
}
