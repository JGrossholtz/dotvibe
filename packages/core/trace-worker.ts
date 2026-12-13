import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Problem } from './errors.js';
import { resolveProject } from './projects.js';
import type { Project } from './tickets.js';
import type { SpecQuery } from './spec-views.js';
import type { TraceQuery } from './trace.js';

type Query = TraceQuery | SpecQuery | { kind: 'test'; id: string; run?: string }
  | { kind: 'coverage'; release?: string; requirement?: string };
type Work = { project: Project; home: string; query: Query };

async function read(project: Project, home: string, query: Query) {
  if (query.kind === 'coverage') return (await import('./coverage.js')).evidenceFor(project, home, query);
  if (query.kind === 'test') {
    return query.run ? (await import('./results.js')).historicalTest(project, query.id, query.run)
      : (await import('./test-catalog.js')).definition(project, query.id);
  }
  if (query.kind === 'index' || query.kind === 'links' || query.kind === 'commit') {
    return (await import('./trace.js')).trace(project, home, query);
  }
  return (await import('./spec-views.js')).specRead(project, query);
}

if (!isMainThread && workerData?.type === 'trace') {
  const { project, home, query }: Work = workerData;
  try {
    const current = resolveProject(project.repo, home, project.knowledge);
    parentPort!.postMessage({ result: await read(current, home, query) });
  } catch (error) {
    parentPort!.postMessage(error instanceof Problem ? { code: error.code, references: error.references } : { code: 'traceUnavailable' });
  }
}

function inspect(work: Work) {
  return new Promise((resolve, reject) => {
    const reader = new Worker(new URL('./trace-worker.js', import.meta.url), { workerData: { type: 'trace', ...work } });
    reader.once('message', ({ result, code, references }) => code ? reject(new Problem(code, references)) : resolve(result));
    const failed = () => reject(new Problem('traceUnavailable'));
    reader.once('error', failed);
    reader.once('exit', failed);
  });
}

// A single history reader per daemon keeps Git and SQLite waits off the local event loop.
export function traceReader(project: Project, home: string) {
  let ready = Promise.resolve();
  return (query: Query) => {
    const pending = ready.then(() => inspect({ project, home, query }));
    ready = pending.then(() => {}, () => {});
    return pending;
  };
}

export function traceRoute(route: string): Query | undefined {
  if (route === '/v1/specs') return { kind: 'specs' };
  const doc = /^\/v1\/specs\/([\w-]+)(?:\?(revision|version)=([\w-]+))?$/.exec(route);
  if (doc) return { kind: 'spec', id: doc[1]!, revision: doc[2] === 'revision' ? doc[3] : undefined,
    version: doc[2] === 'version' ? doc[3] : undefined };
  const related = /^\/v1\/specs\/([\w-]+)\/related(\?scope=subtree)?$/.exec(route);
  if (related) return { kind: 'specRelated', id: related[1]!, subtree: !!related[2] };
  const history = /^\/v1\/specs\/([\w-]+)\/history$/.exec(route);
  if (history) return { kind: 'specHistory', id: history[1]! };
  const comparison = /^\/v1\/specs\/([\w-]+)\/compare\?from=([\w-]+)&to=([\w-]+)$/.exec(route);
  if (comparison) return { kind: 'specCompare', id: comparison[1]!, from: comparison[2]!, to: comparison[3]! };
  const test = /^\/v1\/tests\/([\w-]+)(?:\?run=([\w-]+))?$/.exec(route);
  if (test) return { kind: 'test', id: test[1]!, run: test[2] };
  if (route === '/v1/coverage' || route.startsWith('/v1/coverage?')) {
    const params = new URLSearchParams(route.slice('/v1/coverage'.length));
    for (const [k, v] of params) {
      if (!['requirement', 'release'].includes(k) || params.getAll(k).length !== 1 || !/^[\w-]+$/.test(v)) return;
    }
    return { kind: 'coverage', requirement: params.get('requirement') ?? undefined, release: params.get('release') ?? undefined };
  }
  if (route === '/v1/trace') return { kind: 'index' };
  const links = /^\/v1\/links\/([\w-]+)(\?scope=subtree)?$/.exec(route);
  if (links) return { kind: 'links', id: links[1]!, subtree: !!links[2] };
  const commit = /^\/v1\/commits\/([\w-]+)\/([\w-]+)$/.exec(route);
  if (commit) return { kind: 'commit', repository: commit[1]!, oid: commit[2]! };
}
