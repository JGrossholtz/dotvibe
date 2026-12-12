import text from '../../locales/en-US.json';

const sessionKey = 'dotvibe:viewer';
export type WorkerStatus = {
  worker: {
    id: string; declared: string[]; detected: string[]; max_concurrent_runs: number;
    paths: { repository: string; knowledge: string };
  };
  sync: { state: string; offline: boolean };
};

export async function connect() {
  const code = new URLSearchParams(location.hash.slice(1)).get('connect');
  if (code) {
    history.replaceState(null, '', location.pathname);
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

export async function request<T>(route: string, command?: { body: unknown; revision: string; id: string }): Promise<T> {
  const options = command ? {
    method: 'POST', headers: {
      ...authHeaders(), 'Content-Type': 'application/json', 'If-Match': '"' + command.revision + '"',
      'Idempotency-Key': command.id
    }, body: JSON.stringify(command.body)
  } : { headers: authHeaders() };
  const response = await fetch('/v1/' + route, { ...options, signal: AbortSignal.timeout(20000) })
    .catch(() => { throw new Error(text['board.notSaved']); });
  if (response.status === 403) throw new Error(text['board.connection']);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? text['board.notSaved']);
  return data;
}
