import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Problem } from './errors.js';
import { resolveProject } from './projects.js';
import type { Project } from './tickets.js';
import type { TraceQuery } from './trace.js';

type Query = TraceQuery | { kind: 'test'; id: string; run?: string }
  | { kind: 'coverage'; release?: string; requirement?: string };
type Work = { project: Project; home: string; query: Query };

async function read(project: Project, home: string, query: Query) {
  if (query.kind === 'coverage') return (await import('./coverage.js')).evidenceFor(project, home, query);
  if (query.kind === 'test') {
    return query.run ? (await import('./results.js')).historicalTest(project, query.id, query.run)
      : (await import('./test-catalog.js')).definition(project, query.id);
  }
  return (await import('./trace.js')).trace(project, home, query);
}

if (!isMainThread && workerData?.type === 'trace') {
  const { project, home, query }: Work = workerData;
  try {
    const current = resolveProject(project.repo, home, project.knowledge);
    parentPort!.postMessage({ result: await read(current, home, query) });
  } catch (error) {
    parentPort!.postMessage({ code: error instanceof Problem ? error.code : 'traceUnavailable' });
  }
}

function inspect(work: Work) {
  return new Promise((resolve, reject) => {
    const reader = new Worker(new URL('./trace-worker.js', import.meta.url), { workerData: { type: 'trace', ...work } });
    reader.once('message', ({ result, code }) => code ? reject(new Problem(code)) : resolve(result));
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
