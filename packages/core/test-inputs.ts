import { dirname, join } from 'node:path';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { codeFingerprint } from './fingerprint.js';
import { git } from './git.js';
import { criteria, specifications } from './requirements.js';
import { fullId } from './revisions.js';
import { type Definition, inputDigest } from './test-catalog.js';
import { type Project, repository, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

type Rule = { id: string; spec: string; revision: number; text: string; active: boolean; contract: string };
type Binding = { id: string; spec: string; revision: number; requirement: string; contract: string };

function interfaces(root: string) {
  const file = 'docs/arch/model/architecture.yaml';
  if (!inputDigest(root, file)) return [];
  const { interfaces } = decode(readKnowledge(root, file));
  if (!Array.isArray(interfaces) || interfaces.some(item => !item?.id || !Array.isArray(item.requirements))) {
    throw new Problem('invalidTrace');
  }
  return interfaces;
}

function head(path: string) {
  const id = git(path, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (!id || !fullId(id)) throw new Problem('invalidRevision');
  return id;
}

// The ticket's code checkout and the primary knowledge directory have separate revisions.
export function ticketProject(project: Project, path: string): Project {
  return { repo: path, knowledge: project.knowledge, storage: 'external-local' };
}

export function evidenceContext(project: Project) {
  const source_repository = repository(project), source_commit = head(project.repo);
  const workspace = codeFingerprint(project.repo);
  const root = project.knowledge;
  const contracts = interfaces(root);
  const rules = new Map<string, Rule>();
  const documents: string[] = [];
  for (const { header, body, sha256 } of specifications(root)) {
    const { id: spec, revision, status } = header;
    if (typeof spec !== 'string' || !validId(spec) || typeof revision !== 'number'
        || !Number.isSafeInteger(revision) || revision < 1) throw new Problem('missingRequirements');
    documents.push(sha256);
    for (const { id, text } of criteria(body)) {
      if (rules.has(id)) throw new Problem('missingRequirements');
      const linked = contracts.filter(item => item.requirements.includes(id));
      rules.set(id, { id, spec, revision, text, active: status !== 'archived', contract: digest(JSON.stringify(linked)) });
    }
  }
  if (source_commit !== head(project.repo)) throw new Problem('unverifiedFiles');
  const storage = project.storage ?? (root === join(project.repo, '.vibe') ? 'embedded' : 'external-local');
  const knowledge_revision = storage === 'embedded' ? source_commit :
    storage === 'external-git' ? head(dirname(root)) : digest(JSON.stringify([documents.sort(), contracts]));
  const candidate = { source_repository, source_commit, knowledge_revision };

  function bind(test: Definition) {
    const requirements: Binding[] = [];
    let complete = !test.missing_source && test.requirements.length > 0;
    const revisions: Record<string, number> = Object.create(null);
    for (const id of test.requirements) {
      const rule = rules.get(id);
      if (!rule?.active) { complete = false; continue; }
      const { spec, revision, contract } = rule;
      revisions[spec] = revision;
      requirements.push({ id, spec, revision, contract, requirement: digest(rule.text) });
    }
    for (const [spec, revision] of Object.entries(test.pins)) if (revisions[spec] !== revision) complete = false;
    const contracts = Object.fromEntries(test.contracts.map(file => [file, inputDigest(root, file)]));
    if (Object.values(contracts).includes(null)) complete = false;
    const inputs = { workspace, test: test.digest, requirements, contracts };
    const revision = digest(JSON.stringify([candidate, inputs]));
    return { inputs, revision, complete, spec_revisions: revisions };
  }
  return { candidate, rules, bind, workspace };
}

export type EvidenceContext = ReturnType<typeof evidenceContext>;
export type Inputs = ReturnType<EvidenceContext['bind']>['inputs'];
