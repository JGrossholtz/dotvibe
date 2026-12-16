#!/usr/bin/env node
import { projectHome, workerPaths } from '../../packages/core/paths.js';
import { join, resolve } from 'node:path';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { presentation } from '../../packages/core/locale.js';
import { resolveProject, storageMode } from '../../packages/core/projects.js';
import { setup } from '../../packages/core/setup.js';
import { savedSpecLink } from '../../packages/core/spec-link.js';
import { Problem } from '../../packages/core/errors.js';
import { createTask, readTicket, ticketRecords } from '../../packages/core/tickets.js';
import { abandonPrototype, accessWorkspace, cleanPrototype } from '../../packages/core/experiments.js';

function argumentsFor(args: string[]) {
  try {
    return parseArgs({
      args, allowPositionals: true, options: {
        agents: { type: 'string' }, locale: { type: 'string' }, repo: { type: 'string' }, home: { type: 'string' }, knowledge: { type: 'string' }, json: { type: 'boolean' },
        apply: { type: 'boolean' }, install: { type: 'string' }, 'check-auth': { type: 'boolean' }, models: { type: 'string' },
        'allow-spec': { type: 'boolean' }, capability: { type: 'string', multiple: true }, offline: { type: 'boolean' }, authorize: { type: 'string' }, run: { type: 'string' },
        storage: { type: 'string' }, 'project-id': { type: 'string' }, 'knowledge-branch': { type: 'string' },
        observation: { type: 'string', multiple: true }, artifact: { type: 'string', multiple: true }, child: { type: 'string' },
        impact: { type: 'string' }, link: { type: 'string' }, revision: { type: 'string' }, hunk: { type: 'string', multiple: true }, commit: { type: 'string', multiple: true },
        message: { type: 'string' }, sha256: { type: 'string' }, output: { type: 'string' },
        suggestion: { type: 'string', multiple: true }, after: { type: 'string' },
        result: { type: 'string' }, text: { type: 'string' }, corrects: { type: 'string' }, 'request-id': { type: 'string' },
        remote: { type: 'string' }, refresh: { type: 'boolean' }, reason: { type: 'string' }, confirm: { type: 'boolean' },
        requirement: { type: 'string' }, subtree: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, title: { type: 'string' },
        description: { type: 'string' }, priority: { type: 'string' }, assignee: { type: 'string' }, deadline: { type: 'string' },
        ticket: { type: 'string' }, workflow: { type: 'string' }, type: { type: 'string' }, branch: { type: 'string' }, 'target-version': { type: 'string' }
      }
    });
  } catch {
    throw new Problem('usage');
  }
}

async function main(args: string[]) {
  const { values: { locale, ...values }, positionals } = argumentsFor(args);
  const { text, format } = presentation(locale ?? process.env.DOTVIBE_LOCALE);
  if (values.help) return console.log(text['cli.usage']);
  const [resource, action, id] = positionals;
  if (values.observation && !(resource === 'ticket' && action === 'ask') && !(resource === 'spec' && action === 'propose')) {
    throw new Problem('usage');
  }
  if ((values.impact !== undefined || values.artifact || values.child !== undefined)
      && (resource !== 'spec' || action !== 'propose')) throw new Problem('usage');
  const link = values.link === undefined ? undefined : savedSpecLink(values.link);
  if (link === null || ((link || values['allow-spec']) && resource !== 'view')) throw new Problem('usage');
  const discussion = action === 'discuss' || action === 'recover' || action === 'revise';
  const selection = resource === 'ticket' && ['selection', 'select', 'return-trial', 'prepare-integration', 'resume-integration'].includes(action ?? '');
  const graph = resource === 'workflow' && action === 'draft';
  if (!selection && ((!graph && resource !== 'spec' && values.revision !== undefined) || values.hunk || values.commit)) throw new Problem('usage');
  if (values.refresh && (resource !== 'ticket' || action !== 'pr-review')) throw new Problem('usage');
  if (values.authorize !== undefined && !(resource === 'spec' && action === 'propose')
      && (resource !== 'ticket' || (!discussion && action !== 'run' && action !== 'ask' && action !== 'draft-pr'))) {
    throw new Problem('usage');
  }
  if (values.result !== undefined && (resource !== 'ticket' || action !== 'complete-stage')) throw new Problem('usage');
  if (values.requirement !== undefined && resource !== 'coverage') throw new Problem('usage');
  if (values.subtree && !(resource === 'spec' && action === 'related') && (resource !== 'trace' || action !== 'links')) throw new Problem('usage');
  if (values.deadline !== undefined && (resource !== 'ticket' || action !== 'create')) throw new Problem('usage');
  const repo = resolve(values.repo ?? '.');
  const knowledge = values.knowledge === undefined ? undefined : resolve(values.knowledge);
  const home = projectHome(repo, values.home ?? process.env.DOTVIBE_HOME);
  if (resource === 'paths' && positionals.length === 1) {
    const paths = workerPaths(home);
    return console.log(values.json ? JSON.stringify(paths) : Object.entries(paths).map(([k,v])=>k+' '+v).join('\n'));
  }
  if (values.agents !== undefined && (resource !== 'lab' || action || values.agents !== 'codex')) throw new Problem('usage');
  if (resource === 'lab') {
    if (!values.home || positionals.length > 2 || (action && action !== 'view' && action !== 'stop')
        || Object.keys(values).some(key => !['home', 'json', 'agents'].includes(key))) throw new Problem('usage');
    const { start, control } = await import('../../packages/core/daemon.js');
    const { printProject } = await import('../../packages/core/print/project.js');
    if (action === 'stop') {
      const result = await control(join(home, 'worker'), 'stop/print');
      return console.log(values.json ? JSON.stringify(result) : text['cli.stopped']);
    }
    if (!action) {
      const lab = printProject(home, values.agents === 'codex');
      await start(lab.project, lab.home, [], true, lab);
    }
    const result = await control(join(home, 'worker'), 'view/print');
    return console.log(values.json ? JSON.stringify(result) : result.url);
  }
  if (values.models !== undefined) {
    if (resource !== 'doctor' || positionals.length !== 1 || values.models !== 'codex'
        || Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'offline', 'models'].includes(key))) {
      throw new Problem('usage');
    }
    const { codexProgram } = await import('../../packages/core/codex-process.js');
    const { inspectCodex } = await import('../../packages/core/codex.js');
    const project = resolveProject(repo, home, knowledge);
    const report = await inspectCodex(codexProgram(project, home, undefined, !!values.offline));
    if (values.json) return console.log(JSON.stringify(report));
    console.log(report.runner, report.version, report.executable);
    console.log(text['cli.catalog']);
    for (const model of report.catalog) console.log(model, text[report.allowed.includes(model) ? 'cli.allowed' : 'cli.unlisted']);
    for (const model of report.missing) console.log(model, text['cli.missingModel']);
    return;
  }
  if (resource === 'session' && action === 'replay' && id && positionals.length === 3) {
    const { replay } = await import('../../packages/core/replay.js');
    const result = replay(id);
    if (values.json) return console.log(JSON.stringify(result));
    console.log(text['cli.replay']);
    for (const step of result.steps) console.log(step.ticket, step.stage, step.role ?? '-', step.mode, step.reason);
    return;
  }
  if ((resource === 'init' || resource === 'doctor') && positionals.length === 1) {
    const { install, apply, remote, branch } = values;
    const doctor = resource === 'doctor';
    if (values.knowledge === '' || (doctor && apply) || (!doctor && values['check-auth'])
        || (install !== undefined && (!apply || (install !== 'codex' && install !== 'claude')))) {
      throw new Problem('usage');
    }
    const report = setup({
      repo, home, knowledge, branch, remote, doctor, apply, install, checkAuth: values['check-auth'],
      projectId: values['project-id'], knowledgeBranch: values['knowledge-branch'],
      storage: values.storage === undefined ? undefined : storageMode(values.storage)
    });
    if (!report.ok) process.exitCode = 1;
    if (values.json) return console.log(JSON.stringify(report));
    console.log(report.action, report.platform, report.storage, report.repository ?? '');
    console.log(report.remote ?? text['setup.local'], report.default_branch ?? '', report.knowledge ?? '');
    if (report.knowledge_branch) console.log(text['setup.knowledgeBranch'], report.knowledge_branch);
    console.log(report.registry.action, report.registry.path);
    for (const file of report.files) console.log(file.action, file.path);
    if (report.inventory) {
      for (const item of report.inventory.files) if (item.kind !== 'source') console.log(item.kind, item.path);
      for (const module of report.inventory.modules) console.log(text['inventory.module'], module.path, module.pin, module.state);
    }
    for (const check of report.checks) {
      console.log(check.status, check.code, check.version ?? '', check.message);
      if (check.install && check.status === 'warning') console.log('  ', check.install);
      if (check.connect) console.log('  ', check.connect);
    }
    if (report.action === 'preview' && report.ok) console.log(text['setup.next']);
    return;
  }
  if (positionals.length === 1 && (resource === 'start' || resource === 'status' || resource === 'stop' || resource === 'view')) {
    const { start, control } = await import('../../packages/core/daemon.js');
    const result = resource === 'start'
      ? await start(resolveProject(repo, home, knowledge), home, values.capability ?? [], !!values.offline)
      : await control(home, values['allow-spec'] ? 'view/spec' : resource);
    if (link) result.url += '&' + link.slice(1);
    if (values.json) return console.log(JSON.stringify(result));
    if (resource === 'stop') return console.log(text['cli.stopped']);
    if (resource === 'view') return console.log(result.url);
    const { url, worker, sync } = result;
    console.log(text['cli.worker'], worker.id, url);
    console.log(text['cli.detected'], worker.detected.join(', '));
    console.log(text['cli.declared'], worker.declared.join(', '));
    console.log(text['cli.sync'], sync.state);
    console.log(text['cli.view']);
    return;
  }
  if (resource === 'artifact' || (resource === 'ticket' && action === 'artifact')) {
    const add = resource === 'ticket';
    const list = action === 'list';
    const allowed = ['home', 'repo', 'knowledge', 'json', 'offline',
      ...add ? ['request-id', 'sha256', 'message'] : list ? ['ticket'] : ['ticket', 'output']];
    const ticket = add ? id : values.ticket;
    if (!ticket || Object.keys(values).some(key => !allowed.includes(key))
        || (add ? positionals.length !== 4 : list ? positionals.length !== 2
          : action !== 'read' || positionals.length !== 3 || !values.output)) throw new Problem('usage');
    const { attachmentCommand } = await import('./attachments.js');
    const result = await attachmentCommand(home, resolveProject(repo, home, knowledge), ticket,
      add ? { type: 'add', file: positionals[3]!, message: values.message, sha256: values.sha256, key: values['request-id'] }
        : list ? { type: 'list' } : { type: 'read', id: id!, output: values.output! }, !!values.offline);
    if (values.json) return console.log(JSON.stringify(result));
    if ('artifacts' in result) {
      for (const item of result.artifacts) console.log(item.id, item.message_id, item.state, item.media_type, item.size_bytes, item.expires_at);
    } else console.log(result.id, result.message_id, result.media_type, result.sha256, result.expires_at);
    return;
  }
  if (values.output !== undefined || values.message !== undefined || values.sha256 !== undefined) throw new Problem('usage');
  if (resource === 'docs') {
    if (!action || !['list','show','links','check'].includes(action) ||
        positionals.length !== (['show','links'].includes(action) ? 3 : 2) ||
        Object.keys(values).some(key=>!['repo','knowledge','home','json'].includes(key))) throw new Problem('usage');
    const { documentation } = await import('../../packages/core/documentation.js');
    const { repositoryRoot } = await import('../../packages/core/git.js');
    const project = resolveProject(repo,home,knowledge);
    const checkout = repositoryRoot(repo);
    const root = project.repo !== checkout && !knowledge ? join(checkout,'.vibe') : project.knowledge;
    const result = documentation(root).query(action,id);
    if (values.json) return console.log(JSON.stringify(result));
    return console.log(stripVTControlCharacters(result.text ?? JSON.stringify(result,null,2)));
  }
  if (resource === 'spec') {
    const allowed = ['repo', 'knowledge', 'home', 'json', 'offline'];
    if (action === 'list') allowed.push('text');
    if (action === 'propose') allowed.push('ticket', 'impact', 'text', 'authorize', 'request-id', 'observation', 'artifact', 'child', 'title');
    if (action === 'proposals') allowed.push('ticket');
    if (action === 'related') allowed.push('subtree');
    if (action === 'show') allowed.push('revision', 'target-version');
    if (values.revision !== undefined && values['target-version'] !== undefined) throw new Problem('usage');
    if (Object.keys(values).some(key => !allowed.includes(key))) throw new Problem('usage');
    const { currentSpecs } = await import('../../packages/core/spec-tree.js');
    const project = resolveProject(repo, home, knowledge);
    if (action === 'proposals' && positionals.length === 2 && values.ticket) {
      const { documentationRequest } = await import('../../packages/core/daemon.js');
      const view = await documentationRequest(home, project, values.ticket);
      if (values.json) return console.log(JSON.stringify(view));
      for (const item of view.proposals) {
        console.log(item.id, item.spec, item.at, stripVTControlCharacters(item.actor), item.state);
        console.log(stripVTControlCharacters(item.impact));
        for (const other of item.conflicts) console.log(other.ticket, other.proposal, [other.spec, ...other.requirements].filter(Boolean).join(', '));
      }
      return;
    }
    if (action === 'propose' && id && positionals.length === 3 && values.ticket) {
      const { previewChange } = await import('../../packages/core/doc-preview.js');
      const body = values.text === '-' ? (await import('node:fs')).readFileSync(0, 'utf8') : values.text;
      if ((values.child !== undefined) !== (values.title !== undefined)
          || (!values.observation && (values.artifact || values.child !== undefined))) throw new Problem('usage');
      const prototype = values.observation && { observations: values.observation, artifacts: values.artifact ?? [],
        ...(values.child !== undefined && { child: { id: values.child, title: values.title } }) };
      const data = { action: 'submit', spec: id, text: body, impact: values.impact, ...(prototype && { prototype }) };
      const { documentationRequest } = await import('../../packages/core/daemon.js');
      if (values.authorize !== undefined) {
        const receipt = await documentationRequest(home, project, values.ticket, values.authorize, data, values['request-id']);
        if (values.json) return console.log(JSON.stringify(receipt));
        return console.log(receipt.id, receipt.ticket, receipt.actor, receipt.revision);
      }
      if (values['request-id'] !== undefined) throw new Problem('usage');
      const plan: ReturnType<typeof previewChange> = prototype
        ? await documentationRequest(home, project, values.ticket,
          currentSpecs(project).show(id).sha256, data, undefined, true)
        : previewChange(project, values.ticket, data);
      if (values.json) return console.log(JSON.stringify(plan));
      console.log(plan.ticket, plan.spec, plan.base.sha256, plan.draft.sha256);
      if (plan.prototype) {
        for (const note of plan.prototype.observations) {
          console.log(text['finding.observed'], note.id, note.finding.candidate,
            text[note.finding.workspace_state === 'clean' ? 'handoff.clean' : 'handoff.dirty'], stripVTControlCharacters(note.text));
        }
        for (const ref of plan.prototype.artifacts) console.log(text['finding.reference'], ref.id, ref.sha256, ref.expires_at);
      }
      console.log(stripVTControlCharacters(plan.impact));
      for (const rule of plan.requirements) console.log(rule.id, rule.change);
      for (const edge of plan.links) console.log(edge.origin, edge.relation, edge.target);
      console.log(stripVTControlCharacters(plan.patch));
      return console.log(text['change.preview'], plan.revision);
    }
    if (action === 'list' && positionals.length === 2) {
      const result = currentSpecs(project).list(values.text);
      if (values.json) return console.log(JSON.stringify(result));
      if (values.text?.trim()) {
        for (const hit of result.matches) console.log(hit.id, hit.requirement ?? '', stripVTControlCharacters(hit.title));
      } else {
        for (const row of result.specs) console.log(row.number, row.id, row.title);
      }
      return;
    }
    if (id && action === 'related' && positionals.length === 3) {
      const { specRecords } = await import('../../packages/core/spec-views.js');
      const result = specRecords(project, id, values.subtree);
      if (values.json) return console.log(JSON.stringify(result));
      for (const link of result.links) {
        console.log(link.origin, link.relation, link.target, stripVTControlCharacters(link.source), link.revision);
      }
      for (const row of result.records) {
        console.log(row.id, stripVTControlCharacters(row.title), row.references.join(', '),
          text[row.direct ? 'docs.direct' : 'docs.inherited'], row.missing ? text['docs.unavailable'] : '');
      }
      return;
    }
    const { specHistory } = await import('../../packages/core/spec-history.js');
    const history = specHistory(project);
    if (id && action === 'history' && positionals.length === 3) {
      const result = history.history(id);
      if (values.json) return console.log(JSON.stringify(result));
      for (const e of result.entries) console.log(e.revision, e.oid ?? 'working', e.date ?? '-', stripVTControlCharacters(e.author ?? '-'),
        e.status, e.approval ?? '-', stripVTControlCharacters(e.file));
      return;
    }
    if (id && action === 'compare' && positionals.length === 5) {
      const diff = history.compare(id, positionals[3]!, positionals[4]!);
      if (values.json) return console.log(JSON.stringify(diff));
      for (const side of [diff.from, diff.to]) console.log(side.revision, side.oid ?? 'working',
        side.date ?? '-', stripVTControlCharacters(side.author ?? '-'), side.status, side.approval ?? '-');
      for (const rule of diff.requirements) console.log(rule.id, rule.change);
      return console.log(stripVTControlCharacters(diff.patch));
    }
    const parent = positionals[3];
    if (id && ((action === 'show' && positionals.length === 3) || (action === 'check-parent' && parent && positionals.length === 4))) {
      const move = parent ? { id, parent: parent === 'root' ? null : parent } : undefined;
      const result = move ? currentSpecs(project, move).show(id) : history.show(id, values.revision, values['target-version']);
      if (values.json) return console.log(JSON.stringify(result));
      console.log(result.breadcrumb.map(row => row.title).join(' → '));
      console.log(result.number, result.id, result.revision, result.status, stripVTControlCharacters(result.file));
      if (!move) console.log(stripVTControlCharacters(result.body));
      return;
    }
    throw new Problem('usage');
  }
  if (resource === 'coverage' && action === 'show' && positionals.length === 2) {
    const { evidenceFor } = await import('../../packages/core/coverage.js');
    const result = evidenceFor(resolveProject(repo, home, knowledge), home,
      { release: values['target-version'], requirement: values.requirement });
    if (values.json) return console.log(JSON.stringify(result));
    console.log(result.candidate.source_repository, result.candidate.source_commit, result.candidate.knowledge_revision);
    for (const key of ['linked', 'covered', 'validated', 'exempt'] as const) {
      console.log(text[`coverage.${key}`], result.summary[key] + '/' + result.summary.total);
    }
    for (const row of result.requirements) {
      console.log(row.id, stripVTControlCharacters(row.title), text[`coverage.${row.status}`], row.blockers.join(', '));
      for (const check of result.tests.filter(t => row.tests.includes(t.id))) {
        console.log(' ', check.id, text[`coverage.${check.status}`], check.reasons.join(', '),
          check.history[0]?.run_id ?? '', check.history[0]?.source_commit ?? '');
      }
    }
    return;
  }
  if (resource === 'test' && (action === 'prepare' || action === 'record' || values.run !== undefined)) {
    if (!id || !values.run || positionals.length !== 3 || (values['target-version'] && action !== 'prepare')) {
      throw new Problem('usage');
    }
    const { prepareTest, recordTest, historicalTest } = await import('../../packages/core/results.js');
    const project = resolveProject(repo, home, knowledge);
    const run = values.run;
    const execute = (target: typeof project) => action === 'prepare' ? prepareTest(target, home, id, run, values['target-version'])
      : action === 'record' ? recordTest(target, home, id, run)
      : action === 'show' ? historicalTest(target, id, run) : null;
    const { preparedWorkspace } = await import('../../packages/core/preparation.js');
    const { ticketProject } = await import('../../packages/core/test-inputs.js');
    const { withWorkspace } = await import('../../packages/core/worktrees.js');
    if (values.ticket !== undefined && (action !== 'prepare' && action !== 'record')) throw new Problem('usage');
    const result = values.ticket === undefined ? execute(project)
      : withWorkspace(project, values.ticket, home, 'inspect', (workspace, { ticket }) => {
        const source = ticket.workflow === 'prototype' && ticket.stage === 'prepare'
          ? preparedWorkspace(project, home, ticket).workspace : workspace;
        return execute(ticketProject(project, source.path));
      });
    if (!result) throw new Problem('usage');
    if (values.json) return console.log(JSON.stringify(result));
    console.log(result.case, result.run_id, result.result, result.source_commit, result.knowledge_revision);
    if (action === 'prepare') console.log(text['checks.prepared'], join(home, 'runs', result.run_id, 'result.yaml'));
    if (action === 'show' && 'definition' in result) {
      console.log(stripVTControlCharacters(JSON.stringify(result, null, 2)));
    }
    return;
  }
  if (resource === 'test' && (action === 'list' || action === 'show')) {
    const { definition, testCatalog } = await import('../../packages/core/test-catalog.js');
    const project = resolveProject(repo, home, knowledge);
    if (action === 'list' && positionals.length === 2) {
      const index = [...testCatalog(project).values()].map(({ id, kind, title, revision, requirements, file }) =>
        ({ id, kind, title, revision, requirements, file })).sort((a, b) => a.id.localeCompare(b.id));
      if (values.json) return console.log(JSON.stringify(index));
      for (const item of index) console.log(item.id, item.kind, stripVTControlCharacters(item.title), item.file);
      return;
    }
    if (action !== 'show' || !id || positionals.length !== 3) throw new Problem('usage');
    const item = definition(project, id);
    if (values.json) return console.log(JSON.stringify(item));
    console.log(item.id, item.kind, stripVTControlCharacters(item.title), item.revision, item.digest);
    console.log(text['checks.requirements'], item.requirements.join(', '));
    if (item.contracts.length) console.log(text['checks.contracts'], stripVTControlCharacters(item.contracts.join(', ')));
    if (item.source) console.log(text[item.missing_source ? 'checks.missingSource' : 'checks.source'], item.source);
    if (item.setup) console.log(text['checks.setup'], stripVTControlCharacters(item.setup));
    if (item.steps.length) console.log(text['checks.steps'], stripVTControlCharacters(item.steps.join('\n')));
    if (item.expected) console.log(text['checks.expected'], stripVTControlCharacters(item.expected));
    if (item.evidence) console.log(text['checks.evidence'], stripVTControlCharacters(item.evidence));
    return;
  }
  if (resource === 'trace' && action === 'mark') {
    if (!id || positionals.length !== 4 || Object.keys(values).some(key =>
      !['repo', 'knowledge', 'json', 'apply', 'home', 'offline'].includes(key))) throw new Problem('usage');
    const { markTest } = await import('../../packages/core/test-marker.js');
    const result = markTest({ repo, knowledge: knowledge ?? join(repo, '.vibe') }, id, positionals[3]!, !!values.apply);
    if (values.json) return console.log(JSON.stringify(result));
    console.log(text[result.present ? 'trace.markPresent' : result.changed ? 'trace.markAdded' : 'trace.markPreview'],
      result.path, result.comment);
    return;
  }
  if (resource === 'trace') {
    const { trace } = await import('../../packages/core/trace.js');
    const query = action === 'index' && positionals.length === 2 ? { kind: 'index' as const }
      : action === 'links' && id && positionals.length === 3 ? { kind: 'links' as const, id, subtree: !!values.subtree }
      : action === 'commit' && id && positionals.length === 4 ? { kind: 'commit' as const, repository: id, oid: positionals[3]! }
      : null;
    if (!query) throw new Problem('usage');
    const result = trace(resolveProject(repo, home, knowledge), home, query);
    if (values.json) return console.log(JSON.stringify(result));
    const show = (...values: (string | number)[]) =>
      console.log(stripVTControlCharacters(values.join(' ')).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ''));
    for (const repo of result.repositories) {
      show(text['trace.history'], repo.repository, repo.head ?? text['trace.empty'], repo.read_at);
      if (repo.stale) show(text['trace.stale']);
      if (repo.shallow) show(text['trace.shallow']);
    }
    for (const entry of result.warnings) {
      show(text[entry.code === 'outsideHistory' ? 'trace.outside' : 'trace.wrongKind'], entry.repository, entry.oid, entry.id ?? '');
    }
    if (result.kind === 'index') {
      show(text['trace.records'], result.records, text['trace.links'], result.links);
    } else if (result.kind === 'links') {
      show(result.record.id, result.record.missing ? text['trace.missing'] : result.record.title);
      if (!result.commits.length) show(text['trace.noLinks']);
      for (const row of result.commits) {
        show(row.repository, row.oid, row.summary, row.date, row.author);
        for (const link of row.provenance) show(' ', link.id, link.provenance.join(', '));
      }
      for (const row of result.suggestions) show(text['trace.suggestions'], row.repository, row.oid, row.summary);
    } else {
      const row = result.commit;
      show(row.repository, row.oid, row.summary, row.date, row.author, row.pull_request ? '#' + row.pull_request : text['trace.noPR']);
      for (const link of [...row.links, ...row.suggestions]) show(link.kind, link.id, link.title, link.provenance.join(', '));
      if (row.confirmation) show(row.confirmation.author, row.confirmation.reason);
      for (const file of result.files) show(file);
      show(result.patch ?? text['trace.patchUnavailable']);
    }
    return;
  }
  if (resource === 'backlog' && action === 'show' && positionals.length === 2) {
    const { backlog } = await import('../../packages/core/backlog.js');
    const result = backlog(resolveProject(repo, home, knowledge));
    if (values.json) return console.log(JSON.stringify(result));
    if (result.urgent.length) console.log(text['label.immediate']);
    for (const ticket of result.urgent) {
      console.log(ticket.id, ticket.priority, ticket.target_version ?? text['plan.unscheduled'], ticket.title);
    }
    for (const group of result.groups) {
      console.log(group.id ?? text['plan.unscheduled'], group.version?.name ?? '');
      for (const ticket of group.tickets) console.log(ticket.rank, ticket.id, ticket.priority, ticket.title);
    }
    console.log(result.revision);
    return;
  }
  if (graph) {
    if (positionals.length > 3 || !!id !== !!values.revision || (!id && values['request-id'])
        || Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'revision', 'request-id'].includes(key))) {
      throw new Problem('usage');
    }
    const { graphRequest } = await import('../../packages/core/daemon.js');
    const { decode } = await import('../../packages/core/workflow.js');
    const { readFileSync } = await import('node:fs');
    const input = id ? decode(readFileSync(id === '-' ? 0 : id, 'utf8')) : undefined;
    const state = await graphRequest(home, resolveProject(repo, home, knowledge), values.revision, input, values['request-id']);
    if (values.json) return console.log(JSON.stringify(state));
    if (!state.graph) throw new Problem(state.conflict ? 'concurrentEdit' : 'invalidWorkflow');
    const { stringify } = await import('yaml');
    process.stdout.write('# --revision ' + state.revision + '\n' + stringify(state.graph));
    return;
  }
  if (resource === 'workflow' && (((action === 'show' || action === 'export') && positionals.length === 2)
      || (action === 'validate' && positionals.length === 3 && id))) {
    const { decode, loadWorkflow, pinnedWorkflow, sources } = await import('../../packages/core/workflow.js');
    const { readFileSync } = await import('node:fs');
    const project = resolveProject(repo, home, knowledge);
    if (values.ticket && (id || values.workflow || action === 'export')) throw new Problem('usage');
    let report;
    if (values.ticket) report = pinnedWorkflow(project, readTicket(project, values.ticket));
    else {
      const raw = sources(project, values.workflow === 'prototype');
      if (id) raw.workflow = readFileSync(id, 'utf8').replaceAll('\r\n', '\n');
      report = loadWorkflow(project, raw);
      if (values.workflow && values.workflow !== report.id) throw new Problem('invalidWorkflow');
      if (action === 'validate' && report.id === 'standard-sdd') {
        const { graphIssues } = await import('../../packages/core/graph-routes.js');
        const { sensitive } = await import('../../packages/core/codex.js');
        const issues = graphIssues(report);
        if (issues.length) throw new Problem('invalidRoutes', issues.map(issue =>
          text[`route.${issue.code}`] + (issue.stage && !sensitive(issue.stage) ? ' (' + issue.stage + ')' : '')));
      }
      if (action === 'export') {
        process.stdout.write(values.json ? JSON.stringify(decode(raw.workflow)) + '\n' : raw.workflow);
        return;
      }
    }
    if (values.json) return console.log(JSON.stringify(report));
    console.log(report.revision, report.digest);
    for (const stage of report.stages) console.log(stage.id, stage.mode, stage.agent_id ?? '-', stage.session_policy);
    for (const p of report.profiles) console.log(p.id, p.name, p.runner ?? '-', p.model ?? '-', p.used_by.join(', '));
    return;
  }
  if (resource !== 'ticket' || values.apply || values.install || values['check-auth'] || values.storage) throw new Problem('usage');
  const project = resolveProject(repo, home, knowledge);

  if (id && positionals.length === 3 && action === 'attach') {
    if (!values.run || Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'run'].includes(key))) throw new Problem('usage');
    const { attachTerminal } = await import('../../packages/core/daemon.js');
    return attachTerminal(home, project, id, values.run);
  }
  if (id && positionals.length === 3 && action === 'workflow-migration') {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json'].includes(key))) throw new Problem('usage');
    const { revisionPreview } = await import('../../packages/core/daemon.js');
    const plan = await revisionPreview(home, project, id);
    if (values.json) return console.log(JSON.stringify(plan));
    console.log(id, plan.from.revision, plan.stage, '→', plan.to.revision, plan.destination);
    console.log(text['version.profiles'], plan.profiles.map(p => p.id).join(', ') || '-');
    for (const policy of plan.policies) console.log(policy.id, policy.before?.policy ?? '-', '→', policy.after?.policy ?? '-');
    for (const visit of plan.visits) console.log(visit.stage, visit.id);
    for (const s of plan.sessions) console.log(s.visit, s.role, s.group, s.profile);
    console.log(text['version.decisions'], plan.decisions.join(', ') || '-');
    console.log(text['migration.repeat'], plan.recheck.join(', '));
    return console.log(plan.blocker ?? plan.revision);
  }
  if (id && positionals.length === 3 && action === 'migration') {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json'].includes(key))) throw new Problem('usage');
    const { migrationPreview } = await import('../../packages/core/daemon.js');
    const plan = await migrationPreview(home, project, id);
    if (values.json) return console.log(JSON.stringify(plan));
    console.log(id, plan.type, plan.from.revision, plan.from.stage, '→', plan.to.revision, plan.to.stage);
    console.log(plan.worker, plan.phase, plan.automation_run ?? '-', plan.branch, plan.candidate);
    console.log(text['migration.repeat'], plan.recheck.join(', '));
    console.log(plan.stages.join(' → '));
    return console.log(plan.revision);
  }
  if (id && positionals.length === 3 && action === 'takeover') {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json'].includes(key))) throw new Problem('usage');
    const { takeoverView } = await import('../../packages/core/daemon.js');
    const current = await takeoverView(home, project, id);
    if (values.json) return console.log(JSON.stringify(current));
    console.log(id, current.stage, current.visit_id, current.phase, current.worker);
    console.log(current.branch, current.candidate, current.workspace_state, current.automation_run ?? '-');
    for (const file of current.changed_files) console.log(file);
    for (const event of current.history) console.log(event.at, event.action, event.actor, event.run_id);
    return console.log(current.revision);
  }
  if (id && positionals.length === 3 && (action === 'ask' || discussion || action === 'runs' || action === 'cancel')) {
    if ((action === 'ask') !== (values.text !== undefined) || (action === 'cancel') !== !!values.run
        || Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'text', 'authorize', 'run', 'observation'].includes(key))) {
      throw new Problem('usage');
    }
    const { turnCommand } = await import('../../packages/core/daemon.js');
    const input = values.text === '-' ? (await import('node:fs')).readFileSync(0, 'utf8') : values.text;
    const result = await turnCommand(home, project, id, action, input, values.authorize, values.run, values.observation);
    if (values.json) return console.log(JSON.stringify(result));
    for (const turn of Array.isArray(result) ? result : [result]) {
      console.log(turn.ticket, turn.profile, turn.runner, turn.version, turn.provider, turn.model);
      if (turn.reason === 'review_required') {
        if (turn.access === 'project_read_spec_edit') console.log(text['clarify.edits']);
        if (turn.project_sources) console.log(text['clarify.readOnly'], turn.project_sources.revision);
        console.log(text[turn.network ? 'cli.turnOnline' : 'cli.turnLocal']);
        console.log(text[turn.login === 'worker' ? 'cli.turnWorkerLogin' : 'cli.turnLocalLogin']);
        console.log(turn.files.join(', '), turn.instruction_digest);
        if (turn.draft_preview) console.log(stripVTControlCharacters(turn.draft_preview));
        if (turn.implementation) {
          console.log(turn.implementation.mode, turn.implementation.context, turn.implementation.previous_run ?? '-');
          console.log(stripVTControlCharacters(turn.implementation_preview));
        }
        if (turn.discussion) {
          const recovery = turn.discussion.recovery;
          if (recovery) {
            if (turn.discussion.revises) console.log(text['cli.reviseReview'], turn.discussion.revises);
            console.log(text['cli.recoverReview'], recovery.checkpoint.id, recovery.reason);
            console.log(turn.workspace.candidate, recovery.refreshed.join(', '));
            for (const result of recovery.results) console.log(result.test, result.run, result.verdict);
            for (const stale of recovery.stale_results) console.log(text['cli.staleCheck'], stale);
            for (const choice of recovery.decisions) console.log(choice.question, choice.answer);
          }
          for (const rule of turn.requirements) console.log(rule.id, rule.spec, rule.revision);
          console.log(text['cli.shareDiscussion']);
          console.log(turn.discussion.mode, turn.discussion.visit, turn.discussion.sent.map((m: { id: string }) => m.id).join(', '));
        }
        console.log(text[turn.discussion ? 'cli.discussReview' : 'cli.turnReview'], turn.revision);
      } else {
        console.log(turn.run_id, turn.status, turn.reason ?? '');
        for (const event of turn.events) console.log(event.sequence, event.at, event.type);
        if (turn.output) console.log(turn.output.text);
      }
    }
    return;
  }

  const intervention = action === 'pause' || action === 'resume';
  if ((action === 'transitions' || action === 'complete-stage' || intervention) && positionals.length === 3 && id) {
    const allowed = ['repo', 'knowledge', 'home', 'json'];
    if (action === 'complete-stage') allowed.push('result', 'run', 'reason', 'request-id');
    if (intervention) allowed.push('reason', 'request-id');
    if ((intervention && !values.reason) || (action === 'complete-stage' && !values.result) || Object.keys(values).some(key => !allowed.includes(key))) {
      throw new Problem('usage');
    }
    const { transitionRequest } = await import('../../packages/core/daemon.js');
    const body = intervention ? { action, reason: values.reason } :
      action === 'complete-stage' ? { result: values.result, run_id: values.run, reason: values.reason } : undefined;
    const saved = await transitionRequest(home, project, id, body, values['request-id']);
    if (saved.transition?.outcome === 'blocked') process.exitCode = 1;
    if (values.json) return console.log(JSON.stringify(saved));
    if (saved.attempts) console.log(id, saved.stage, saved.visit_id, Object.keys(saved.transitions).join(', '));
    if (saved.integration) {
      const current = saved.integration;
      console.log(text['board.target'], stripVTControlCharacters(current.target), current.base, '→', current.candidate);
      if (current.patch_digest) console.log(text['integration.patch'], current.patch_digest);
      for (const code of current.blockers) console.log(text[('integration.' + code) as keyof typeof text]);
    }
    for (const attempt of saved.attempts ?? [saved]) {
      console.log(attempt.at, attempt.author, attempt.run_id, attempt.text);
      console.log(attempt.transition.candidate_revision, attempt.transition.knowledge_revision);
      const { check, outcome, approval, integration } = attempt.transition;
      if (outcome === 'applied' && approval) console.log(text['integration.decision'], approval.digest);
      if (outcome === 'applied' && integration) console.log(text['integration.receipt'], integration.operation,
        stripVTControlCharacters(integration.target), integration.base, '→', integration.candidate);
      if (outcome === 'applied' && check) console.log(check.visit_id, check.source_commit, check.result,
        '·', text['transition.exit'], check.exit_code, '·', check.command.join(' '));
    }
    return;
  }

  if (action === 'findings' && positionals.length === 3 && id) {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json'].includes(key))) throw new Problem('usage');
    const { findingRequest } = await import('../../packages/core/daemon.js');
    const view = await findingRequest(home, project, id);
    if (values.json) return console.log(JSON.stringify(view));
    for (const note of view.observations) {
      console.log(note.id, note.finding.candidate, text[note.finding.workspace_state === 'clean' ? 'handoff.clean' : 'handoff.dirty']);
      console.log(stripVTControlCharacters(note.text));
    }
    for (const ref of view.artifacts) console.log(text['finding.reference'], ref.id, ref.message_id, ref.sha256, ref.expires_at);
    return;
  }
  if ((action === 'thread' || action === 'comment' || action === 'observe' || action === 'question') && positionals.length === 3 && id) {
    const { conversation } = await import('../../packages/core/daemon.js');
    if (action !== 'thread' && values.text === undefined) throw new Problem('usage');
    if (action !== 'question' && (values.suggestion || values.after)) throw new Problem('usage');
    if (action !== 'comment' && values.corrects) throw new Problem('usage');
    const body = action === 'question'
      ? { kind: 'question', text: values.text, suggestions: values.suggestion, after: values.after }
      : action === 'observe' ? { text: values.text, finding: true }
      : action === 'comment' ? { text: values.text, corrects: values.corrects } : undefined;
    const result = await conversation(home, project, id, body, values['request-id'], values.offline);
    if (values.json) return console.log(JSON.stringify(result));
    for (const message of result.messages ?? [result]) {
      console.log(message.id, message.at, message.author, message.kind, message.corrects ?? '');
      if (message.finding) console.log(message.finding.candidate,
        text[message.finding.workspace_state === 'clean' ? 'handoff.clean' : 'handoff.dirty']);
      console.log(message.text);
    }
    if (result.pending_exports) console.log(format('cli.pendingExports', { count: result.pending_exports }));
    return;
  }

  if (selection && id && positionals.length === 3) {
    const allowed = ['repo', 'knowledge', 'home', 'json'];
    if (action !== 'selection') allowed.push('revision', 'request-id');
    if (action === 'select') allowed.push('hunk', 'commit');
    if (Object.keys(values).some(key => !allowed.includes(key)) || (action !== 'selection' && !values.revision)) {
      throw new Problem('usage');
    }
    const { selectionRequest } = await import('../../packages/core/daemon.js');
    const body = action === 'select' ? { action, hunks: values.hunk, commits: values.commit }
      : action === 'return-trial' ? { action: 'revise' } : action === 'prepare-integration' ? { action: 'prepare' }
      : action === 'resume-integration' ? { action: 'resolve' } : undefined;
    const result = await selectionRequest(home, project, id, values.revision, body, values['request-id']);
    if (values.json) return console.log(JSON.stringify(result));
    if (body) return console.log(result.stage, result.id, result.candidate ?? '');
    console.log(result.ticket, result.stage, result.base, result.head);
    console.log(result.remote ?? '', result.target_branch, result.target);
    if (!result.target_verified) console.log(text['trial.cached']);
    if (result.dirty || result.current !== result.head) console.log(text['selection.excluded']);
    if (result.selection) console.log(result.selection.id, stripVTControlCharacters(result.selection.patch));
    else {
      for (const commit of result.commits) console.log(commit.oid, stripVTControlCharacters(commit.title));
      for (const hunk of result.hunks) console.log(hunk.id, hunk.file, stripVTControlCharacters(hunk.patch));
    }
    if (result.preparation) {
      const { state, branch, candidate, base, path, conflicts, patch } = result.preparation;
      console.log(state, branch, base, candidate ?? '', path);
      if (state === 'conflict') console.log(text['selection.conflict'], conflicts.join(', '));
      if (patch) console.log(stripVTControlCharacters(patch));
    }
    if (result.review) {
      const { check, blockers, required } = result.review;
      const title = (key: string) => text[('trial.' + key) as keyof typeof text] ?? key;
      if (check) console.log(check.run, check.verdict, check.candidate_revision);
      for (const reason of blockers) console.log(title(reason));
      console.log(text['trial.recheck'], required.map(title).join(' · '));
      console.log(text['trial.pending']);
    }
    return console.log(text['selection.revision'], result.revision);
  }
  if (action === 'fingerprint' && id && positionals.length === 3) {
    const { withWorkspace } = await import('../../packages/core/worktrees.js');
    const { fingerprint } = await import('../../packages/core/fingerprint.js');
    const state = withWorkspace(project, id, home, 'inspect', fingerprint);
    if (values.json) return console.log(JSON.stringify(state));
    for (const [field, value] of Object.entries(state)) console.log(field, value);
    return;
  }

  if (action === 'pr-review' && id && positionals.length === 3) {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'refresh'].includes(key))) throw new Problem('usage');
    const { reviewRequest } = await import('../../packages/core/daemon.js');
    const view = await reviewRequest(home, project, id, values.refresh);
    if (values.json) return console.log(JSON.stringify(view));
    console.log(view.repository + '#' + view.pull_request, view.target_branch, view.base_oid);
    console.log(view.work_branch, view.candidate);
    for (const item of view.history) {
      console.log(item.checked_at, item.head, item.host.merge_state);
      for (const review of item.reviews) console.log(review.actor ?? '-', review.decision, review.candidate);
      for (const check of item.checks) console.log(check.origin ?? '-', check.name, check.result ?? check.status, check.candidate);
    }
    for (const reason of view.blockers) {
      if (reason === 'refreshRequired' && view.offline) console.log(text['review.offline']);
      else if (reason !== 'refreshRequired' || view.tracking_oid === view.base_oid) {
        console.log(text[('review.' + reason) as keyof typeof text]);
      }
    }
    return console.log(text[view.eligible ? 'review.ready' : view.stale ? 'review.saved' : 'review.blocked']);
  }

  if (action === 'draft-pr' && id && positionals.length === 3) {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'authorize'].includes(key))) throw new Problem('usage');
    const { draftRequest } = await import('../../packages/core/daemon.js');
    const plan = await draftRequest(home, project, id, values.authorize);
    if (values.json) return console.log(JSON.stringify(plan));
    console.log(plan.repository, plan.remote, plan.target_branch, plan.base_oid);
    console.log(plan.work_branch, plan.candidate, '·', text['trace.changes'], plan.changed_files);
    if (plan.status === 'empty') return console.log(text['draft.empty']);
    console.log(text['draft.account'], plan.account);
    if (plan.status === 'linked') return console.log(text['draft.linked'], plan.url);
    console.log(text[plan.push ? 'draft.createBranch' : 'draft.reuseBranch']);
    console.log(plan.title);
    console.log(plan.body);
    if (plan.pull_request) console.log('#' + plan.pull_request);
    return console.log(text[plan.pull_request ? 'draft.link' : 'draft.authorize'], plan.revision);
  }

  const checking = action === 'run' && id && positionals.length === 3 && readTicket(project, id);
  if (checking && (checking.workflow !== 'prototype' || checking.stage === 'prepare')) {
    if (Object.keys(values).some(key => !['repo', 'knowledge', 'home', 'json', 'authorize'].includes(key))) {
      throw new Problem('usage');
    }
    const { actionRequest } = await import('../../packages/core/daemon.js');
    const result = await actionRequest(home, project, id, values.authorize);
    if (values.authorize && result.status !== 'completed') process.exitCode = 1;
    if (values.json) return console.log(JSON.stringify(result));
    console.log(result.ticket, result.worker, result.stage, result.action, result.required.join(', '));
    if (result.missing) return console.log(text['cli.checkMissing'], result.missing.join(', '));
    console.log(result.branch, result.candidate, result.workflow_revision, result.workflow_digest);
    console.log(text['cli.checkScope']);
    if (result.command) console.log(result.command.join(' '));
    for (const file of result.files) console.log(file.sha256, file.path);
    if (result.run_id) return console.log(text['cli.checkResult'], result.run_id, result.status, result.exit_code);
    return console.log(text['cli.checkReview'], result.revision);
  }

  if ((action === 'open' || action === 'terminal' || action === 'run' || action === 'reopen')
      && positionals.length === 3 && id) {
    if (action === 'open' && values.offline && readTicket(project, id).source.remote) throw new Problem('unverifiedTarget');
    const workspace: Record<string, string> = accessWorkspace(project, id, home, action);
    if (values.json) return console.log(JSON.stringify(workspace));
    console.log(format('cli.workspace', workspace));
    if (workspace.trial_path) console.log(text['selection.trialPath'], workspace.trial_path);
    return;
  }

  if (action === 'cleanup' && positionals.length === 3 && id) {
    const result = cleanPrototype(project, id, home, values.confirm);
    if (values.json) return console.log(JSON.stringify(result));
    return console.log(format(result.removed ? 'cli.removed' : 'cli.preview', { path: result.path }));
  }

  if (action === 'list' && positionals.length === 2) {
    const tickets = ticketRecords(project).map(record => record.ticket);
    if (values.json) return console.log(JSON.stringify(tickets));
    console.log(format('count.tickets', { count: tickets.length }));
    for (const ticket of tickets) console.log(ticket.id, ticket.priority, ticket.type, ticket.stage, ticket.title);
    return;
  }

  let ticket;
  if (action === 'create' && positionals.length === 2 && values.type
      && values.title !== undefined && values.branch !== undefined) {
    ticket = createTask(project, {
      type: values.type, title: values.title, description: values.description, branch: values.branch,
      remote: values.remote, priority: values.priority, workflow: values.workflow, assignee: values.assignee, deadline: values.deadline,
      targetVersion: values['target-version']
    });
  } else if (action === 'abandon' && positionals.length === 3 && id) {
    ticket = abandonPrototype(project, id, home, values.reason);
  } else if (action === 'show' && positionals.length === 3 && id) {
    ticket = readTicket(project, id);
  } else {
    throw new Problem('usage');
  }
  if (values.json) return console.log(JSON.stringify(ticket));
  const fields: Record<string, string> = {
    id: ticket.id, title: ticket.title, type: ticket.type, stage: ticket.stage,
    workflow_revision: ticket.workflow_revision, repository: ticket.source.repository, branch: (ticket.source.remote ? ticket.source.remote + '/' : '') + ticket.source.target_branch,
    version: ticket.target_version ?? text['plan.unscheduled']
  };
  console.log(format('cli.ticket', fields));
  for (const entry of ticket.prototype_history ?? []) {
    console.log(entry.at, entry.actor, entry.action, entry.reason ?? '');
  }
}

const args = process.argv.slice(2);
try {
  await main(args);
} catch (error) {
  const { code, message } = error instanceof Problem ? error : new Problem('storage');
  console.error(args.includes('--json') ? JSON.stringify({ code, message }) : message);
  process.exitCode = 1;
}
