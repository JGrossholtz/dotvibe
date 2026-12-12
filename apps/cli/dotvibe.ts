#!/usr/bin/env node
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import text from '../../locales/en-US.json' with { type: 'json' };
import { resolveProject, storageMode } from '../../packages/core/projects.js';
import { setup } from '../../packages/core/setup.js';
import { Problem } from '../../packages/core/errors.js';
import { createPrototype, readTicket } from '../../packages/core/tickets.js';
import { abandonPrototype, accessPrototype, cleanPrototype } from '../../packages/core/experiments.js';

function argumentsFor(args: string[]) {
  try {
    return parseArgs({
      args, allowPositionals: true, options: {
        repo: { type: 'string' }, home: { type: 'string' }, knowledge: { type: 'string' }, json: { type: 'boolean' },
        apply: { type: 'boolean' }, install: { type: 'string' }, 'check-auth': { type: 'boolean' },
        storage: { type: 'string' }, 'project-id': { type: 'string' }, 'knowledge-branch': { type: 'string' },
        remote: { type: 'string' }, reason: { type: 'string' }, confirm: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' }, title: { type: 'string' },
        type: { type: 'string' }, branch: { type: 'string' }, 'target-version': { type: 'string' }
      }
    });
  } catch {
    throw new Problem('usage');
  }
}

function main(args: string[]) {
  const { values, positionals } = argumentsFor(args);
  if (values.help) return console.log(text['cli.usage']);
  const [resource, action, id] = positionals;
  const repo = resolve(values.repo ?? '.');
  const knowledge = values.knowledge === undefined ? undefined : resolve(values.knowledge);
  const home = resolve(values.home ?? process.env.DOTVIBE_HOME ?? join(homedir(), '.dotvibe'));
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
    for (const check of report.checks) {
      console.log(check.status, check.code, check.version ?? '', check.message);
      if (check.install && check.status === 'warning') console.log('  ', check.install);
      if (check.connect) console.log('  ', check.connect);
    }
    if (report.action === 'preview' && report.ok) console.log(text['setup.next']);
    return;
  }
  if (resource !== 'ticket' || values.apply || values.install || values['check-auth'] || values.storage) throw new Problem('usage');
  const project = resolveProject(repo, home, knowledge);

  if ((action === 'open' || action === 'terminal' || action === 'run' || action === 'reopen')
      && positionals.length === 3 && id) {
    const workspace: Record<string, string> = accessPrototype(project, id, home, action);
    return console.log(values.json ? JSON.stringify(workspace)
      : text['cli.workspace'].replace(/\{(\w+)\}/g, (_, key) => workspace[key] ?? ''));
  }

  if (action === 'cleanup' && positionals.length === 3 && id) {
    const result = cleanPrototype(project, id, home, values.confirm);
    if (values.json) return console.log(JSON.stringify(result));
    return console.log(text[result.removed ? 'cli.removed' : 'cli.preview'].replace('{path}', () => result.path));
  }

  let ticket;
  if (action === 'create' && positionals.length === 2 && values.type === 'prototype'
      && values.title !== undefined && values.branch !== undefined) {
    ticket = createPrototype(project, {
      title: values.title, branch: values.branch, targetVersion: values['target-version']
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
    workflow_revision: ticket.workflow_revision, repository: ticket.source.repository, branch: ticket.source.target_branch,
    version: ticket.target_version ?? text['plan.unscheduled']
  };
  console.log(text['cli.ticket'].replace(/\{(\w+)\}/g, (_, key) => fields[key] ?? ''));
  if ('prototype_history' in ticket) {
    for (const entry of ticket.prototype_history ?? []) {
      console.log(entry.at, entry.actor, entry.action, entry.reason ?? '');
    }
  }
}

const args = process.argv.slice(2);
try {
  main(args);
} catch (error) {
  const { code, message } = error instanceof Problem ? error : new Problem('storage');
  console.error(args.includes('--json') ? JSON.stringify({ code, message }) : message);
  process.exitCode = 1;
}
