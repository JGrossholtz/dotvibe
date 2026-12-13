import { savedSpecLink } from '../../packages/core/spec-link.js';
import { text } from './language.js';

const sessionKey = 'dotvibe:viewer';
export type WorkerStatus = {
  worker: {
    declared_models: { runner: string; model: string }[];
    id: string; declared: string[]; detected: string[]; max_concurrent_runs: number;
    paths: { repository: string; knowledge: string };
  };
  sync: { state: string; offline: boolean };
};

export async function connect() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = params.get('connect');
  if (code) {
    params.delete('connect');
    const target = savedSpecLink('#' + params.toString());
    history.replaceState(null, '', location.pathname + (target ?? ''));
    const response = await fetch('/v1/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code })
    });
    if (!response.ok) throw new Error(text['board.connection']);
    sessionStorage.setItem(sessionKey, (await response.json()).token);
  }
  if (!sessionStorage.getItem(sessionKey)) throw new Error(text['board.connection']);
}

export function authHeaders() {
  return { authorization: 'Bearer ' + sessionStorage.getItem(sessionKey) };
}

export class RequestError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export async function request<T>(route: string, command?: { body: unknown; revision: string; id: string }, timeout = 20000): Promise<T> {
  const options = command ? {
    method: 'POST', headers: {
      ...authHeaders(), 'Content-Type': 'application/json', 'If-Match': '"' + command.revision + '"',
      'Idempotency-Key': command.id
    }, body: JSON.stringify(command.body)
  } : { headers: authHeaders() };
  const response = await fetch('/v1/' + route, { ...options, signal: AbortSignal.timeout(timeout) })
    .catch(() => { throw new Error(text['board.notSaved']); });
  if (response.status === 403) throw new Error(text['board.connection']);
  const data = await response.json();
  if (!response.ok) throw new RequestError(data.code, data.message ?? text['board.notSaved']);
  return data;
}

export function subscribe(route: () => string, receive: (update: import('../../packages/core/events.js').Update) => void,
  status: (notice: string) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let delay = 250;
  let timer: ReturnType<typeof setTimeout>;
  async function listen() {
    try {
      const response = await fetch('/v1/' + route(), { headers: authHeaders(), signal, cache: 'no-store' });
      if (response.status === 403) return status(text['board.connection']);
      if (!response.ok || !response.body) {
        const data = await response.json();
        return status(data.message || text['board.notSaved']);
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      delay = 250;
      status('');
      let buffer = '';
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const frames = buffer.split('\n\n');
        buffer = frames.pop()!;
        for (const frame of frames) {
          const line = frame.split('\n').find(row => row.startsWith('data: '));
          if (line && !signal.aborted) receive(JSON.parse(line.slice(6)));
        }
      }
    } catch {
      // Retry the stream only. Mutations need explicit acknowledgment or a user retry.
    }
    if (signal.aborted) return;
    status(text['discussion.reconnecting']);
    timer = setTimeout(listen, delay);
    delay = Math.min(delay * 2, 4000);
  }
  void listen();
  return () => { controller.abort(); clearTimeout(timer); };
}
