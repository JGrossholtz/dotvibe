import { supportsEffort, type Effort } from './agent-options.js';
import { openCodex, type CodexProgram } from './codex-process.js';
import { Problem } from './errors.js';

// A server message is never a workflow command. Keep the provider's raw frames inside this adapter.
type Row = Record<string, unknown>;
const row = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(value);
export const sensitive = (value: string) => /(?:\b(?:sk-|github_pat_|gh[pousr]_)[\w-]{8,}|-----BEGIN .*PRIVATE KEY-----|authorization:\s*bearer\s+\S+)/i.test(value);
type Contract = {
  actions: readonly string[]; fields: readonly string[];
  list?: { field: string; columns: Record<string, 'string' | 'integer'> };
};
export type TurnOutput = {
  kind: 'message' | 'question' | 'proposal'; text: string; suggestions: string[]; branch_name?: string; fields?: Record<string, string>;
};
export type Progress = 'connected' | 'model_verified' | 'turn_started' | 'responding' | 'cancelling';
export type Outcome = {
  status: 'completed' | 'cancelled' | 'failed'; reason?: Problem['code']; exit_code: number | null;
  output?: TurnOutput;
};
const outputSchema = (session: boolean, branchName?: boolean) => ({
  type: 'object', additionalProperties: false, required: ['kind', 'text', 'suggestions', ...(branchName ? ['branch_name'] : [])],
  properties: {
    kind: { type: 'string', enum: session ? ['question', 'proposal'] : ['message'] },
    text: { type: 'string' }, suggestions: { type: 'array', items: { type: 'string' } },
    ...(branchName && { branch_name: { type: 'string' } })
  }
});

function roleSchema({ actions, fields, list }: Contract) {
  return {
    type: 'object', additionalProperties: false, required: ['action', 'message', ...fields],
    properties: {
      action: { type: 'string', enum: actions }, message: { type: 'string' },
      ...Object.fromEntries(fields.map(key => [key, { type: 'string' }])),
      ...(list && { [list.field]: { type: 'array', items: {
        type: 'object', additionalProperties: false, required: Object.keys(list.columns),
        properties: Object.fromEntries(Object.entries(list.columns).map(([key,type]) => [key,{type}]))
      } } })
    }
  };
}

function output(text: unknown, thread: string, turn: string, session: boolean, contract?: Contract, branchName?: boolean): TurnOutput {
  if (typeof text !== 'string' || text.length > 20000) throw Error();
  const data = row(JSON.parse(text));
  if (contract) {
    const keys = roleSchema(contract).required;
    if (contract.list) {
      const {field,columns} = contract.list;
      const items = data[field];
      const schema = Object.entries(columns);
      if (!Array.isArray(items) || items.some(item => {
        const entry = row(item);
        return Object.keys(entry).length !== schema.length || schema.some(([key,type]) => {
          const value = entry[key];
          return type === 'integer' ? !Number.isSafeInteger(value) :
            typeof value !== 'string' || value.includes('\0') || sensitive(value) || value.includes(thread) || value.includes(turn);
        });
      })) throw Error();
      // Keep the checkpoint format string-based, including for typed provider responses.
      data[field] = JSON.stringify(items);
    }
    if (Object.keys(data).length !== keys.length || keys.some(key => {
      const field = data[key];
      return typeof field !== 'string' || field.includes(thread) || field.includes(turn) ||
        field.includes('\0') || sensitive(field);
    }) || !contract.actions.includes(String(data.action)) || typeof data.message !== 'string' ||
      !data.message.trim() || data.message.length > 1500) throw Error();
    return { kind: 'message', text: data.message, suggestions: [], fields: data as Record<string, string> };
  }
  const { kind, suggestions } = data;
  if (Object.keys(data).length !== (branchName ? 4 : 3) || (!branchName && 'branch_name' in data) ||
      (branchName && (typeof data.branch_name !== 'string' || /[\x00-\x1f]/.test(data.branch_name) ||
        data.branch_name.includes(thread) || data.branch_name.includes(turn) || sensitive(data.branch_name))) || (session ? kind !== 'question' && kind !== 'proposal' : kind !== 'message')
      || typeof data.text !== 'string' || !data.text.trim() || data.text.length > 4000
      || !Array.isArray(suggestions) || suggestions.length > (kind === 'question' ? 10 : 0)
      || suggestions.some(s => typeof s !== 'string' || !s.trim() || s.length > 240)
      || [data.text, ...suggestions].some(s => s.includes(thread) || s.includes(turn) || sensitive(s))) throw Error();
  return data as TurnOutput;
}

export type AgentTools = {
  tools: { name: string; description: string; inputSchema: object }[];
  call: (name: string, args: Row) => unknown;
};
export type CodexRequest = {
  mounts?: string[];
  project?: AgentTools;
  program: CodexProgram; timeoutMs?: number; model: string; instructions: string; input: string; contract?: Contract; effort?: Effort; branchName?: boolean;
  session?: { implementation?: boolean; resume?: string; verify: (handle: string) => void };
};

export function startCodex(request: CodexRequest, progress: (event: Progress) => void) {
  return exchange(request.program, progress, request);
}

export async function inspectCodex(program: CodexProgram) {
  const probe = exchange(program, () => {});
  const result = await probe.done;
  if (result.status !== 'completed') throw new Problem(result.reason ?? 'providerFailed');
  const catalog = Array.from(probe.catalog.keys());
  return {
    runner: 'codex', executable: program.path, version: program.version, login: program.login,
    network: program.network, catalog, allowed: catalog.filter(model => program.models.includes(model)),
    missing: program.models.filter(model => !probe.catalog.has(model)),
    options: catalog.map(model => ({ model, efforts: probe.catalog.get(model), allowed: program.models.includes(model) }))
  };
}

function exchange(program: CodexProgram, progress: (event: Progress) => void, request?: CodexRequest) {
  const process = openCodex(program,request?.mounts,!!request?.project?.tools.length);
  const catalog = new Map<string, Effort[] | undefined>();
  let effortAvailable = !request?.effort;
  const cursors = new Set<string>();
  const writer = process.stdin!;
  let expected = 1;
  let thread = '';
  let turn = '';
  let response: TurnOutput | undefined;
  let final: Omit<Outcome, 'exit_code'> | undefined;
  let cancelling = false;
  let responding = false;
  let kill: NodeJS.Timeout | undefined;
  const timeout = setTimeout(() => fail('providerFailed'), request ? request.timeoutMs ?? 120000 : 15000);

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
  function fail(reason: Problem['code']) {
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
      send('model/list', 3, { limit: 100, includeHidden: false });
    } else if (n === 3 || n >= 7) {
      if (!Array.isArray(reply.data) || reply.data.length > 100) return fail('invalidCatalog');
      for (const value of reply.data) {
        const { model, hidden } = row(value);
        if (hidden === true) continue;
        if ((hidden !== undefined && hidden !== false) || typeof model !== 'string'
            || !/^[\w][\w.:/-]{0,159}$/.test(model) || sensitive(model)) return fail('invalidCatalog');
        const choices = row(value).supportedReasoningEfforts;
        const levels = Array.isArray(choices) ? choices.map(choice => row(choice).reasoningEffort)
          .filter(level => supportsEffort('codex', level)) : undefined;
        catalog.set(model, levels && [...new Set(levels)]);
        if (model === request?.model && request.effort && levels?.includes(request.effort)) effortAvailable = true;
      }
      const cursor = reply.nextCursor;
      if (cursor != null) {
        if (typeof cursor !== 'string' || !cursor || cursor.length > 4096 || cursors.has(cursor)
            || cursors.size >= 99) return fail('invalidCatalog');
        cursors.add(cursor);
        return send('model/list', 6 + cursors.size, { cursor, limit: 100, includeHidden: false });
      }
      if (!request) return finish({ status: 'completed' });
      const { model, instructions } = request;
      if (!catalog.has(model) || !program.models.includes(model)) return fail('modelUnavailable');
      if (!effortAvailable) return fail('invalidEffort');
      const options = { cwd: '/workspace', model, modelProvider: 'openai', approvalPolicy: 'never', sandbox: 'read-only' };
      const resume = request.session?.resume;
      if (resume !== undefined) {
        if (!id(resume)) return fail('sessionConflict');
        send('thread/resume', 4, { ...options, threadId: resume, excludeTurns: true });
      } else {
        send('thread/start', 4, { ...options, ephemeral: !request.session, developerInstructions: instructions,
          dynamicTools: request.project?.tools });
      }
    } else if (n === 4 && request) {
      const { model, input } = request;
      const binding = row(reply.thread);
      const sandbox = row(reply.sandbox);
      if (reply.model !== model || (binding.model != null && binding.model !== model)
          || reply.modelProvider !== 'openai' || binding.modelProvider !== 'openai') {
        return fail('modelUnavailable');
      }
      if (!id(binding.id) || binding.ephemeral !== !request.session || binding.cwd !== '/workspace' || reply.cwd !== '/workspace'
          || reply.approvalPolicy !== 'never' || sandbox.type !== 'readOnly' || sandbox.networkAccess !== false
          || !Array.isArray(reply.instructionSources) || reply.instructionSources.length) return fail('providerScope');
      thread = binding.id;
      if (request.session) {
        if (request.session.resume && thread !== request.session.resume) return fail('sessionConflict');
        try { request.session.verify(thread); }
        catch { return fail('sessionConflict'); }
      }
      progress('model_verified');
      send('turn/start', 5, {
        threadId: thread, cwd: '/workspace', approvalPolicy: 'never', model, effort: request.effort,
        sandboxPolicy: { type: 'readOnly', networkAccess: false },
        outputSchema: request.contract ? roleSchema(request.contract) : outputSchema(!!request.session && !request.session.implementation, request.branchName),
        input: [{ type: 'text', text: input }]
      });
    } else if (n === 5) {
      const current = row(reply.turn);
      if (!id(current.id) || current.status !== 'inProgress') return fail('invalidCompletion');
      turn = current.id;
      progress('turn_started');
    } else if (n !== 6) fail('invalidCompletion');
  }

  const calls = new Set<string>();
  async function toolCall(message: Row) {
    const { callId, threadId, turnId, tool, namespace } = row(message.params);
    const tools = request?.project;
    if (!tools || !turn || threadId !== thread || turnId !== turn || namespace != null || !id(callId)
        || calls.has(callId) || cancelling || response || !tools.tools.some(t => t.name === tool)
        || !(typeof message.id === 'number' || id(message.id))) return fail('providerScope');
    calls.add(callId);
    let result;
    try {
      const value = await tools.call(String(tool), row(row(message.params).arguments));
      if (tool === 'preview_app') {
        const { text, imageUrl } = row(value);
        if (typeof text !== 'string' || typeof imageUrl !== 'string' || !imageUrl.startsWith('data:image/jpeg;base64,')) throw Error();
        result = { success: true, contentItems: [{ type: 'inputText', text }, { type: 'inputImage', imageUrl }] };
      } else result = { success: true, contentItems: [{ type: 'inputText', text: JSON.stringify(value) }] };
    } catch (error) {
      const code = error instanceof Problem ? error.code : 'providerScope';
      result = { success: false, contentItems: [{ type: 'inputText', text: code }] };
    }
    if (final || cancelling) return;
    writer.write(JSON.stringify({ id: message.id, result }) + '\n');
  }

  function receive(message: Row) {
    if (message.error) return fail(message.id === 4 && request?.session?.resume ? 'sessionConflict' : 'providerFailed');
    if (message.id !== undefined) {
      if (message.method === 'item/tool/call') return void toolCall(message).catch(() => fail('providerScope'));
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
      if (item.type === 'dynamicToolCall' && request?.project?.tools.some(t => t.name === item.tool)) return;
      if ((method === 'item/started' || method === 'item/completed')
          && !['agentMessage', 'userMessage', 'reasoning'].includes(String(item.type))) return fail('providerScope');
      if (!cancelling && !responding && (method === 'item/agentMessage/delta' || item.type === 'agentMessage')) {
        responding = true;
        progress('responding');
      }
      if (method === 'item/completed' && item.type === 'agentMessage' && item.phase !== 'commentary') {
        if (response) return fail('invalidCompletion');
        response = output(item.text, thread, turn, !!request?.session && !request.session.implementation, request?.contract, request?.branchName);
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
  send('initialize', 1, { ...(request?.project && { capabilities: { experimentalApi: true } }), clientInfo: { name: 'dotvibe', title: 'dotvibe', version: '0.0.0' } });
  return { done, cancel, catalog };
}
