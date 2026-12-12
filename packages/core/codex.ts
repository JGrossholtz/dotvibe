import { openCodex, type CodexProgram } from './codex-process.js';

// A server message is never a workflow command. Keep the provider's raw frames inside this adapter.
type Row = Record<string, unknown>;
const row = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(value);
export const sensitive = (value: string) => /(?:\b(?:sk-|github_pat_|gh[pousr]_)[\w-]{8,}|-----BEGIN .*PRIVATE KEY-----|authorization:\s*bearer\s+\S+)/i.test(value);
export type TurnOutput = { kind: 'message'; text: string; suggestions: string[] };
export type Progress = 'connected' | 'model_verified' | 'turn_started' | 'responding' | 'cancelling';
export type Outcome = {
  status: 'completed' | 'cancelled' | 'failed'; reason?: string; exit_code: number | null;
  output?: TurnOutput;
};
const outputSchema = {
  type: 'object', additionalProperties: false, required: ['kind', 'text', 'suggestions'],
  properties: {
    kind: { type: 'string', enum: ['message'] },
    text: { type: 'string' }, suggestions: { type: 'array', items: { type: 'string' } }
  }
};

function output(text: unknown, thread: string, turn: string): TurnOutput {
  if (typeof text !== 'string' || text.length > 20000) throw Error();
  const data = row(JSON.parse(text));
  const { kind, suggestions } = data;
  if (Object.keys(data).length !== 3 || kind !== 'message'
      || typeof data.text !== 'string' || !data.text.trim() || data.text.length > 4000
      || !Array.isArray(suggestions) || suggestions.length
      || data.text.includes(thread) || data.text.includes(turn) || sensitive(data.text)) throw Error();
  return data as TurnOutput;
}

export type CodexRequest = { program: CodexProgram; model: string; instructions: string; input: string };

export function startCodex(request: CodexRequest, progress: (event: Progress) => void) {
  const { model, instructions, input } = request;
  const process = openCodex(request.program);
  const writer = process.stdin!;
  let expected = 1;
  let thread = '';
  let turn = '';
  let response: TurnOutput | undefined;
  let final: Omit<Outcome, 'exit_code'> | undefined;
  let cancelling = false;
  let responding = false;
  let kill: NodeJS.Timeout | undefined;
  const timeout = setTimeout(() => fail('providerFailed'), 120000);

  function send(method: string, id?: number, params?: unknown) {
    writer.write(JSON.stringify({ method, id, params }) + '\n');
    if (id) expected = id;
  }
  function finish(result: Omit<Outcome, 'exit_code'>) {
    if (final) return;
    final = result;
    clearTimeout(kill);
    writer.end();
    kill = setTimeout(() => process.kill('SIGKILL'), 8000);
  }
  function fail(reason: string) {
    if (final) return;
    finish({ status: 'failed', reason });
    process.kill('SIGKILL');
  }
  function cancel() {
    if (final || cancelling) return;
    cancelling = true;
    progress('cancelling');
    if (!turn) {
      finish({ status: 'cancelled' });
      process.kill('SIGKILL');
      return;
    }
    send('turn/interrupt', 6, { threadId: thread, turnId: turn });
    kill = setTimeout(() => {
      finish({ status: 'cancelled' });
      process.kill('SIGKILL');
    }, 2500);
  }

  function result(n: number, reply: Row) {
    if (n !== expected) return fail('invalidCompletion');
    expected = 0;
    if (n === 1) {
      if (typeof reply.userAgent !== 'string') return fail('providerFailed');
      progress('connected');
      send('initialized');
      send('account/read', 2, { refreshToken: false });
    } else if (n === 2) {
      const account = row(reply.account);
      if (account.type !== 'chatgpt' && account.type !== 'apiKey') return fail('providerAuth');
      send('model/list', 3, { limit: 100 });
    } else if (n === 3) {
      if (!Array.isArray(reply.data) || !reply.data.some(item => row(item).model === model)) return fail('modelUnavailable');
      send('thread/start', 4, {
        cwd: '/workspace', model, modelProvider: 'openai', approvalPolicy: 'never', sandbox: 'read-only',
        ephemeral: true, developerInstructions: instructions
      });
    } else if (n === 4) {
      const binding = row(reply.thread);
      const sandbox = row(reply.sandbox);
      if (reply.model !== model || reply.modelProvider !== 'openai' || binding.modelProvider !== 'openai') {
        return fail('modelUnavailable');
      }
      if (!id(binding.id) || binding.ephemeral !== true || binding.cwd !== '/workspace' || reply.cwd !== '/workspace'
          || reply.approvalPolicy !== 'never' || sandbox.type !== 'readOnly' || sandbox.networkAccess !== false
          || !Array.isArray(reply.instructionSources) || reply.instructionSources.length) return fail('providerScope');
      thread = binding.id;
      progress('model_verified');
      send('turn/start', 5, {
        threadId: thread, cwd: '/workspace', approvalPolicy: 'never', model,
        sandboxPolicy: { type: 'readOnly', networkAccess: false }, outputSchema,
        input: [{ type: 'text', text: input }]
      });
    } else if (n === 5) {
      const current = row(reply.turn);
      if (!id(current.id) || current.status !== 'inProgress') return fail('invalidCompletion');
      turn = current.id;
      progress('turn_started');
    } else if (n !== 6) fail('invalidCompletion');
  }

  function receive(message: Row) {
    if (message.error) return fail('providerFailed');
    if (message.id !== undefined) {
      if (message.method) return fail('providerScope');
      if (typeof message.id !== 'number' || !message.result) return fail('invalidCompletion');
      return result(message.id, row(message.result));
    }
    const method = message.method;
    const params = row(message.params);
    if (typeof method !== 'string') return fail('invalidCompletion');
    if (method === 'model/rerouted') return fail('modelUnavailable');
    if (method === 'error') return fail('providerFailed');
    if (method.startsWith('hook/') || method === 'turn/diff/updated') return fail('providerScope');
    if (method.startsWith('item/')) {
      if (!turn || params.threadId !== thread || params.turnId !== turn) return fail('invalidCompletion');
      const item = row(params.item);
      if ((method === 'item/started' || method === 'item/completed')
          && !['agentMessage', 'userMessage', 'reasoning'].includes(String(item.type))) return fail('providerScope');
      if (!cancelling && !responding && (method === 'item/agentMessage/delta' || item.type === 'agentMessage')) {
        responding = true;
        progress('responding');
      }
      if (method === 'item/completed' && item.type === 'agentMessage' && item.phase !== 'commentary') {
        if (response) return fail('invalidCompletion');
        response = output(item.text, thread, turn);
      }
    }
    if (method === 'turn/completed') {
      const current = row(params.turn);
      if (!turn || params.threadId !== thread || current.id !== turn) return fail('invalidCompletion');
      if (cancelling && current.status === 'interrupted') return finish({ status: 'cancelled' });
      if (current.status === 'failed') return fail('providerFailed');
      if (current.status !== 'completed' || !response || current.error || cancelling) return fail('invalidCompletion');
      finish({ status: 'completed', output: response });
    }
  }

  let buffer = '';
  process.stdout!.setEncoding('utf8');
  process.stdout!.on('data', (chunk: string) => {
    if (final) return;
    buffer += chunk;
    if (buffer.length > 2 * 1024 * 1024) return fail('invalidCompletion');
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines) {
      if (final) break;
      try { receive(row(JSON.parse(line))); }
      catch { fail('invalidCompletion'); }
    }
  });
  const done = new Promise<Outcome>(resolve => {
    process.once('error', () => fail('providerFailed'));
    writer.on('error', () => fail('providerFailed'));
    process.once('close', exit_code => {
      clearTimeout(kill);
      clearTimeout(timeout);
      if (final && (exit_code === 0 || final.status !== 'completed')) resolve({ ...final, exit_code });
      else resolve({ status: 'failed', reason: 'providerFailed', exit_code });
    });
  });
  send('initialize', 1, { clientInfo: { name: 'dotvibe', title: 'dotvibe', version: '0.0.0' } });
  return { done, cancel };
}
