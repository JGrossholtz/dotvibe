import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { setTimeout as pause } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import { post, printLab } from './print-lab.mjs';

// A private, networkless CLI stand-in for protocol and failure cases. Never pass a login.
function transport(mode) {
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  if (process.argv[2] === '--version') {
    console.log('codex-cli 0.177.4-fixture');
    process.exit(0);
  }
  assert.equal(process.cwd(), '/workspace');
  if (!mode.startsWith('outline')) assert.deepEqual(fs.readdirSync('.'), []);
  assert.equal(process.env.OPENAI_API_KEY, undefined);
  assert.equal(fs.existsSync('/private/codex/auth.json'), false);
  assert.ok(Object.keys(require('node:os').networkInterfaces()).every(n => n === 'lo'));
  const emit = obj => console.log(JSON.stringify(obj));
  const history = '/private/codex/seen';
  function log(value) { fs.appendFileSync(history, JSON.stringify(value) + '\n'); }
  let handle, resume, ephemeral, model, instructions, tools, pending;
  const turn = 'turn-fixture-private';
  const event = (method, fields) => emit({ method, params: { threadId: handle, turnId: turn, ...fields } });
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { method, params, id } = JSON.parse(line);
    if (pending && id === 71) return pending(JSON.parse(line).result);
    const reply = result => emit({ id, result });
    if (method === 'initialize') return reply({ userAgent: 'codex-cli/0.177.4-fixture' });
    if (method === 'initialized') return;
    if (method === 'account/read') return reply({ account: { type: 'chatgpt' } });
    if (method === 'model/list' && mode === 'catalog') {
      assert.equal(params.includeHidden, false);
      if (!params.cursor) return reply({ data: [{ model: 'gpt-6.3-astra' }, { model: 'hidden-test', hidden: true }], nextCursor: 'page-2' });
      assert.equal(params.cursor, 'page-2');
      return reply({ data: [{ model: 'gpt-6.2-sol' }, { model: 'gpt-6.1-terra',
        supportedReasoningEfforts: [{ reasoningEffort: 'medium' }] }] });
    }
    if (method === 'model/list') return reply({ data: mode === 'missing' ? [] :
      ['gpt-6.3-astra', 'gpt-6.2-sol'].map(model => ({ model,
        supportedReasoningEfforts: ['low', 'medium', 'high'].map(reasoningEffort => ({ reasoningEffort })) })) });
    if (method === 'thread/start' || method === 'thread/resume') {
      resume = method === 'thread/resume';
      ephemeral = params.ephemeral ?? false;
      handle = resume ? params.threadId : 'private-fixture-' + require('node:crypto').randomUUID();
      model = params.model;
      instructions = params.developerInstructions;
      tools = params.dynamicTools;
      return reply({ thread: { id: handle, ephemeral, modelProvider: 'openai', cwd: '/workspace', model },
        sandbox: { type: 'readOnly', networkAccess: false }, cwd: '/workspace',
        instructionSources: [], approvalPolicy: 'never', model, modelProvider: 'openai' });
    }
    if (method === 'turn/interrupt') {
      reply({});
      return event('turn/completed', { turn: { id: turn, status: 'interrupted', items: [] } });
    }
    assert.equal(method, 'turn/start');
    assert.equal(params.threadId, handle);
    assert.deepEqual(params.sandboxPolicy, { type: 'readOnly', networkAccess: false });
    const data = JSON.parse(params.input[0].text);
    const { stage } = data;
    assert.equal(ephemeral, stage === 'review' || stage === 'discovery');
    assert.equal(params.outputSchema.additionalProperties, false);
    const prior = fs.existsSync(history) ? fs.readFileSync(history, 'utf8') : '';
    log({ stage, resume, ephemeral, model, input: data, instructions, effort: params.effort });
    reply({ turn: { id: turn, status: 'inProgress' } });
    if (mode === 'wait' && !prior) return;
    if (stage==='documentation') {
      assert.equal(resume,prior.includes('"stage":"documentation"'));
      if(data.intent==='question'){
        assert.deepEqual(data.editable,[]);
        pending=result=>{
          assert.equal(result.success,false);
          assert.equal(result.contentItems[0].text,'providerScope');
          finish({action:'answer',message:'Tax is rounded once.'});
        };
        return emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool:'edit_documentation',
          callId:'docs-denied',arguments:{file:'docs/x.md',before:'a',after:'b'}}});
      }
      const submit=()=>finish({action:'submit',message:'Verified against tax.js.',title:'billing: document tax rounding',why:'Customers need a predictable total.',how:'Link the rule to the calculation.'});
      if(mode==='outline-unchecked') return submit();
      let n=0;
      function ask(tool,args,next){
        pending=result=>{assert.ok(result.success);next(JSON.parse(result.contentItems[0].text));};
        emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool,callId:'docs-'+ ++n,arguments:args}});
      }
      const check=()=>ask('documentation',{action:'check'},r=>{assert.deepEqual(r.unresolved,[]);submit();});
      return ask('documentation',{action:'links',id:'REQ-0002'},links=>{
        assert.ok(links.technical.length);
        if (mode==='outline-bad-doc') return ask('documentation',{action:'show',id:'REQ-0002'},doc=>ask('edit_documentation',{file:doc.file,before:doc.text,after:doc.text.replace('Sources:','No evidence:')},check));
        if (!data.feedback) return check();
        const {file,title}=links.technical.find(s=>s.ids.includes('REQ-0002'));
        ask('edit_documentation',{file,before:'## '+title,after:'## '+title+' (Round only once)'},check);
      });
    }
    if (mode.startsWith('outline')) {
      assert.ok(fs.existsSync('tax.js'));
      assert.equal(process.env.PATH.split(':')[0],'/opt/dotvibe/bin');
      assert.ok(fs.existsSync('/opt/dotvibe/bin/dotvibe'));
      assert.ok(tools.some(t=>t.name==='workspace_shell'));
      if (mode==='outline-bridge') {
        const host='/usr/bin/codex-code-mode-host';
        if (!fs.existsSync(host) || process.argv.includes('code_mode_host')) {
          return finish({action:'report',message:'No access',specifications:[],architecture:'',tests:'',conflicts:'',gaps:''});
        }
        assert.equal(require('node:child_process').execFileSync(host,[],{encoding:'utf8'}).trim(),'bridge');
        assert.equal(fs.existsSync('/bin/sh'),false);
        for (const flag of ['shell_tool','unified_exec','plugins','hooks']) assert.equal(process.argv[process.argv.indexOf(flag)-1],'--disable');
      }
      const overview=data.phase==='reading';
      if (!overview) assert.match(fs.readFileSync(data.evidence[0].overview,'utf8'),/BILLING:CALCULATE/);
      pending=result=>{
        assert.ok(result.success);
        assert.match(result.contentItems[0].text,/Math.round/);
        const schema=params.outputSchema.properties.specifications;
        assert.equal(schema.type,'array');
        assert.equal(schema.items.additionalProperties,false);
        assert.equal(schema.items.properties.line.type,'integer');
        assert.equal(!!schema.items.properties.domain,overview);
        const count=prior.trim().split('\n').filter(Boolean).length;
        const invalid=(mode==='outline-retry' && !overview && count===1) ||
          (mode==='outline-old-location' && count===0);
        const empty=mode==='outline-empty' || (mode==='outline-upgrade' && !count);
        if (mode==='outline-retry' && count===2) assert.match(data.retry,/source line/i);
        const goal=overview ? {domain:'Billing',name:'Calculate',area:'Billing',outcome:'Customers see the tax.'}
          : {name:'ROUND',area:'Billing',outcome:'Customers see rounded tax.'};
        if (mode==='outline-names') {
          const entry={...goal,file:'tax.js',line:1};
          const specifications=overview ? [entry,{...entry,name:'CALCULATE-'.padEnd(41,'A'),outcome:'Customers see the invoice total.'}] :
            count===2 ? [entry,{...entry,name:'X'.repeat(29)}] : [entry];
          return finish({action:'report',message:'Checked',specifications,architecture:'sequenceDiagram\nClient->>Server: POST /tax',
            tests:'test/tax.test.js:1',conflicts:'',gaps:''});
        }
        finish({action:'report',message:'Checked',specifications:empty ? [] :
          [{...goal,file:overview ? '/workspace/tax.js' : './tax.js',line:invalid ? 999 : 1}],
          architecture:mode==='outline-technical' ? (overview ?
            '## Users and context\nCashiers request a quote.\n\n```mermaid\nflowchart LR\n UI[Checkout] -->|Quote| API[Tax service]\n```\n\n```mermaid\nsequenceDiagram\nUI->>API: Send quote\n```\n\n## Tax service\nOwns tax quotes.\n\n### Rates\nLocal rates.\n\n## Checkout\nShows totals.'
            : '## Tax service\n### Currency\n#### Half cents\nRound once.') : mode==='outline-diagram'?'Unverified model text': 'sequenceDiagram\nClient->>Server: POST /tax\nServer-->>Client: tax',
          tests:'test/tax.test.js:1',conflicts:'',gaps:''});
      };
      const read=()=>emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool:'workspace_shell',
        callId:'look',arguments:{command:'head -n 1 tax.js'}}});
      if(mode==='outline-names' && data.retry) {
        const finishRead=pending;
        pending=r=>{
          assert.ok(r.success);
          const result=JSON.parse(r.contentItems[0].text);
          assert.equal(result.valid,false);
          assert.match(result.reason,/duplicate/i);
          pending=finishRead;
          read();
        };
        return emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool:'check_requirement_names',
          callId:'names',arguments:{items:[{name:'round_tax'},{name:'ROUND-TAX'}]}}});
      }
      if (mode!=='outline-check-location') return read();
      assert.ok(tools.some(t=>t.name==='check_source_location'));
      const finishRead=pending;
      const probes=[['/workspace/tax.js',1,true],['./tax.js',3,false],['../tax.js',1,false],['.env',1,false]];
      function probe(){
        const entry=probes.shift();
        if (!entry) { pending=finishRead; return read(); }
        const [file,line,valid]=entry;
        pending=r=>{
          assert.ok(r.success);
          const result=JSON.parse(r.contentItems[0].text);
          assert.equal(result.valid,valid);
          assert.doesNotMatch(JSON.stringify(result),/fixtureVariable|DO_NOT_TRANSMIT|Math.round|\.env/);
          if (file==='./tax.js') assert.equal(result.lines,2);
          probe();
        };
        emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool:'check_source_location',
          callId:'check-'+probes.length,arguments:{file,line}}});
      }
      pending=r=>{ assert.equal(r.success,false); probe(); };
      return emit({id:71,method:'item/tool/call',params:{threadId:handle,turnId:turn,tool:'read_source',
        callId:'filtered',arguments:{path:'tax.js'}}});
    }
    if (mode === 'audit-names' && data.phase === 'functional') {
      return finish({action:'report', message:'Checked', specifications:
        '1 | Device / Update | Installation stops on low battery. | DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY',
        tests:'', gaps:'', architecture:'', conflicts:''});
    }
    if (mode === 'audit-web' && data.phase === 'functional') {
      assert.ok(tools.some(t => t.name === 'preview_app'));
      assert.match(instructions, /preview_app/);
      pending = result => {
        assert.equal(result.success, true);
        assert.match(result.contentItems[0].text, /Hello Taylor/);
        assert.match(result.contentItems[0].text, /Offline confirmed/);
        assert.equal(result.contentItems[1].type, 'inputImage');
        assert.match(result.contentItems[1].imageUrl, /^data:image\/jpeg;base64,\/9j/);
        finish({ action: 'report', message: 'Saw the welcome screen', specifications: '1 | Billing | Customers see a rounded tax.',
          tests: '', gaps: '', architecture: '', conflicts: '' });
      };
      return emit({ id: 71, method: 'item/tool/call', params: { threadId: handle, turnId: turn, tool: 'preview_app',
        callId: 'render', arguments: { path: '/', steps: [{ action: 'fill', selector: '#name', value: 'Taylor' },
          { action: 'click', selector: 'button' }, { action: 'wait', selector: '#offline' }] } } });
    }
    if (mode === 'audit-modules') {
      const reading = data.phase === 'reading';
      return finish({ action: 'report', message: 'Checked project', specifications: reading
        ? 'Round tax. | tax.js:1\nShow tax. | client/tax.js:1\nPrint amount. | client/tax.js:1'
        : '1,2 | Billing | Customers see a rounded tax.\n3 | Printing | Customers can print receipts.',
        tests: '', gaps: '', architecture: 'The client displays computed taxes.', conflicts: '' });
    }
    if (mode === 'audit-recheck' && data.phase === 'functional' && tools?.length) {
      pending = result => {
        assert.equal(JSON.parse(result.contentItems[0].text).text, 'original assertion');
        finish({ action: 'report', message: 'Checked earlier test', specifications: '1 | Billing | Customers see a rounded tax.',
          tests: 'Reviewed test', gaps: '', architecture: '', conflicts: '' });
      };
      return emit({ id: 71, method: 'item/tool/call', params: { threadId: handle, turnId: turn, tool: 'read_source',
        callId: 'earlier', arguments: { path: 'test/older.test.js' } } });
    }
    if (mode === 'audit-tools') {
      assert.ok(tools.some(t => t.name === 'project_files'));
      assert.match(instructions, /read_source/);
      if (data.phase === 'functional') {
        let n = 0;
        function ask(tool, args, then) {
          pending = then;
          emit({ id: 71, method: 'item/tool/call', params: { threadId: handle, turnId: turn, tool, callId: 'tool-' + ++n, arguments: args } });
        }
        return ask('project_files', { contains: 'REQ-TAX-001' }, search => {
          assert.deepEqual(JSON.parse(search.contentItems[0].text).paths, ['docs/specs/tax.md','test/tax.test.js']);
          ask('read_source', { path: 'test/tax.test.js' }, file => {
            assert.match(JSON.parse(file.contentItems[0].text).text, /never run/);
            ask('read_source', { path: 'notes.md' }, omitted => {
              assert.equal(omitted.success, false);
              ask('read_source', { path: '.env' }, secret => {
                assert.equal(secret.success, false);
                finish({ action: 'report', message: 'Checked project', specifications: '1 | Billing | Customers see a rounded tax.',
                  tests: 'test/tax.test.js:1 mentions tax but has no assertion.', gaps: 'Billing needs an assertion for refunds.',
                  architecture: '', conflicts: '' });
              });
            });
          });
        });
      }
    }
    if (stage === 'discovery' && mode === 'audit-compare' && data.phase === 'synthesis'
        && !prior.includes('"phase":"synthesis"')) return;
    if (stage === 'discovery' && mode === 'audit-progress' && prior.trim().split('\n').length === 1 && prior) return;
    if (stage === 'discovery' && data.phase === 'functional') {
      if (mode === 'pause-functional' && !prior.includes('"phase":"functional"')) return;
      const ids = data.evidence.filter(e => /round/i.test(e.observation ?? e.outcome)).map(e => e.id);
      return finish({ action: 'report', message: 'Grouped user outcomes',
        specifications: ids.length ? ids.join(',') + ' | Billing | Customers see the nearest tax amount.' : '',
        architecture: '', tests: '', conflicts: '', gaps: '' });
    }
    if (stage === 'discovery' && mode === 'audit-locations') {
      const reading = data.phase === 'reading';
      const hasTax = data.evidence.some(file => file.path === 'tax.js');
      return finish({ action: 'report', message: 'Fixture report',
        specifications: !reading ? 'Overview only' : !hasTax ? '' :
          'Round the tax. | tax.js:1\nRound the tax. | tax.js:1\nWrong line. | tax.js:99\nWrong path. | other/tax.js:1\nMissing citation.',
        architecture: 'Tax calculator', tests: '', conflicts: '', gaps: '' });
    }
    if (stage === 'discovery') return finish({ action: 'report', message: 'Tax review', specifications: data.phase === 'reading' ? 'tax.js rounds to nearest. | tax.js:1\nRound for invoice. | tax.js:1\nCall helper. | tax.js:1\nUnit test. | test/tax.test.js:1' : 'tax.js rounds to nearest.', architecture: 'tax.js exports tax.', tests: 'test/tax.test.js REQ-TAX-001', conflicts: 'docs/specs/tax.md says up.', gaps: 'Add a rounding boundary case.' });
    if (mode === 'broken') return finish({ action: 'question', message: handle, paper: '', area: '' });
    if (mode === 'unexpected') return finish({ action: 'merge', message: 'Other', paper: '', area: '' });
    if (mode === 'extra') return finish({ action: 'question', message: 'Other', paper: '', area: '', approval: true });
    const laterReview = prior.includes('"stage":"review"');
    const finding = mode === 'finding' && !laterReview;
    const tests = [
      "import test from 'node:test';", "import assert from 'node:assert/strict';",
      "import { validate, layout, print } from '../layout.mjs';",
      "test('unit - keep valid integers', () => assert.equal(validate(30), true));",
      "test('integration - preserve defaults', () => assert.equal(layout().margin, 20));",
      "test('system - add an opt-in label', () => assert.match(print(undefined, undefined, 'Proof'), /Proof/));"
    ].join('\n');
    const change = data.source?.replace('print(size, margin)', "print(size, margin, tag = '')")
      .replace('</svg>', "<title>' + tag + '</title></svg>")
      .replace("<title>' + tag + '</title>", "' + (tag === 'Proof' ? '<title>Proof</title>' : '') + '");
    const result = {
      spec: data.request?.includes('an entire print suite') ? {
        action: 'decompose', message: 'Two independently testable changes are needed.',
        paper: JSON.stringify([
          { key: 'INK-PREVIEW', title: 'Preview duplex output', goal: 'Print operators can spot reversed pages before printing.', acceptance: 'A two-page job shows its front and back.', type: 'feature' },
          { key: 'INK-TRAY', title: 'Report unavailable trays', goal: 'Print operators can choose a supported tray to avoid a failed job.', acceptance: 'Selecting a missing tray shows the supported choices.', type: 'feature', depends_on: ['INK-PREVIEW'] }
        ]), area: ''
      } : !resume && !data.request?.includes('Proof') ?
        { action: 'question', message: 'What should the new option do?', paper: '', area: '' } :
        { action: 'propose', message: 'An optional proof label keeps the existing output by default.',
          paper: 'Keep existing sizes. Add an optional third print argument. For the value Proof, include a title containing Proof. Omit the title otherwise.', area: 'Use the existing minimum of 20 mm.' },
      design: data.epic_plan ? {
        action: 'plan', message: resume ? 'Use the shared proof label in both checks.' : 'Review the shared work first.',
        technical: mode === 'technical' ? JSON.stringify([{ key: 'PROOF', type: 'technical', title: 'Share a Proof label',
          goal: 'Expose an optional Proof title.', acceptance: 'The third argument Proof adds a title.' }]) : '[]',
        dependencies: mode === 'technical' ? JSON.stringify({ 'INK-PREVIEW': ['PROOF'] }) : '{}'
      } : { action: 'propose', message: 'Keep the change in the renderer.',
        settings: 'Leave defaults unchanged.', validator: 'Preserve the minimum.', renderer: 'Add an opt-in title in print when the third argument is Proof.', contract: 'Preserve print(size, margin).' },
      test_definition: { action: 'tests', message: 'Cover validation, layout and the new title.', source: tests },
      dev: { action: 'code', message: 'Limit the new title to the requested label.',
        source: (resume || data.finding) ? data.source?.replace("tag = ''", "tag") : change },
      human_validation: { action: 'guide', message: data.request ? 'Use the Proof option.' : 'Try the optional label with the same page.',
        steps: 'Choose Try it and run the saved Proof example.\nCheck the page title. Remove the option to see the original.' },
      review: { action: finding ? 'code' : 'approved',
        message: finding ? 'Remove the empty string default.' : 'The approved behavior is covered.' }
    }[stage];
    if (mode === 'epic-dialogue' && stage === 'spec' && data.request?.includes('Prioritize tray warnings')) {
      assert.equal(resume, true);
      Object.assign(result, {
        action: 'decompose', message: 'Start with tray warnings because they prevent failed jobs. Preview can follow independently.', area: '',
        paper: JSON.stringify([
          { key: 'INK-TRAY', title: 'Report unavailable trays', goal: 'Print operators can choose a supported tray to avoid a failed job.', acceptance: 'Selecting a missing tray shows the supported choices.', type: 'feature' },
          { key: 'INK-PREVIEW', title: 'Preview duplex output', goal: 'Print operators can spot reversed pages before printing.', acceptance: 'A two-page job shows its front and back.', type: 'feature' }
        ])
      });
    }
    if (mode === 'correction' && stage === 'test_definition') result.source = tests.replace('margin, 20', 'margin, 19');
    if (stage === 'dev' && ['correction', 'retry'].includes(mode)) {
      result.source = change;
      if (!resume && mode === 'correction') {
        result.action = 'correct_tests';
        result.source = tests;
        result.message = 'The approved default is 20 mm. The check incorrectly expected 19.';
      } else if (!resume) result.source = change.replace('>Proof<', '>Draft<');
    }
    if (stage === 'dev' && params.outputSchema.required.includes('example')) {
      result.example = '[null,null,"Proof"]';
      result.expected = 'The page title is Proof when the label is enabled.';
    }
    if (stage === 'human_validation' && !prior.includes('"stage":"human_validation"')) {
      if (mode === 'guide-stop') return;
      if (mode === 'guide-invalid') result.steps = 'Only one step';
      if (mode === 'guide-wrong-action') result.action = 'code';
    }
    if (mode === 'queue' && !prior) setTimeout(() => finish(result), 1200);
    else finish(result);
    function finish(output) {
      if (params.outputSchema.required.includes('branch_name')) {
        assert.match(data.branch_naming, /30 characters/);
        output.branch_name = 'scope-print-options';
      }
      event('item/completed', { item: { type: 'agentMessage', id: 'm', phase: 'final_answer', text: JSON.stringify(output) } });
      event('turn/completed', { turn: { id: turn, status: 'completed', items: [] } });
    }
  });
}

export function sampleRunner(temp, mode) {
  const executable = join(temp, mode==='outline-bridge' ? 'codex' : 'test-codex');
  writeFileSync(executable, '#!/usr/bin/node\n(' + transport.toString() + ')(' + JSON.stringify(mode) + ')\n');
  chmodSync(executable, 0o700);
  return executable;
}
export async function agentProject(t, mode = 'normal', approved = true) {
  const lab = await printLab(t, { agents: 'codex' });
  const path = join(lab.home, 'worker.yaml');
  const config = parse(readFileSync(path, 'utf8'));
  const settings = { executable: sampleRunner(lab.home, mode), enabled: true,
    models: ['gpt-6.3-astra', 'gpt-6.2-sol'], use_cli_login: false, allow_network: false };
  writeFileSync(path, stringify({ ...config, runners: { codex: settings } }));
  const file = join(lab.home, 'providers/codex/seen');
  function calls() {
    return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  }
  async function until(condition, timeout = 18000) {
    const start = Date.now();
    let view;
    do {
      view = await lab.view();
      if (condition(view)) return view;
      if (view.run?.blocked || view.fault) break;
      await pause(80);
    } while (Date.now() - start < timeout);
    assert.fail(JSON.stringify({ stage: view.stage, blocked: view.run?.blocked, fault: view.fault,
      attempts: view.run?.live?.attempts, calls: calls().length }));
  }
  async function authorize() {
    const route = 'agents/access';
    const current = await lab.get(route);
    const result = await lab.request(route, post({ action: 'authorize' }, current.revision));
    assert.ok(result.ok, JSON.stringify(await result.json()));
  }
  if (approved) await authorize();
  return { ...lab, calls, until, authorize };
}
