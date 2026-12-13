import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Problem } from './errors.js';
import { resolveProject } from './projects.js';
import type { Project } from './tickets.js';
import type { TraceQuery } from './trace.js';

type Work = { project: Project; home: string; query: TraceQuery };

if (!isMainThread && workerData?.type === 'trace') {
  const { project, home, query }: Work = workerData;
  try {
    const { trace } = await import('./trace.js');
    const current = resolveProject(project.repo, home, project.knowledge);
    parentPort!.postMessage({ result: trace(current, home, query) });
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
  return (query: TraceQuery) => {
    const pending = ready.then(() => inspect({ project, home, query }));
    ready = pending.then(() => {}, () => {});
    return pending;
  };
}

export function traceRoute(route: string): TraceQuery | undefined {
  if (route === '/v1/trace') return { kind: 'index' };
  const links = /^\/v1\/links\/([\w-]+)(\?scope=subtree)?$/.exec(route);
  if (links) return { kind: 'links', id: links[1]!, subtree: !!links[2] };
  const commit = /^\/v1\/commits\/([\w-]+)\/([\w-]+)$/.exec(route);
  if (commit) return { kind: 'commit', repository: commit[1]!, oid: commit[2]! };
}
