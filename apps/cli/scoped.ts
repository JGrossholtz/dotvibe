#!/usr/bin/node
import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';

// This standalone executable is the only dotvibe client mounted inside a native session.
async function command(argv: unknown[]) {
  const socket = createConnection('/run/dotvibe/commands');
  socket.setTimeout(36000, () => socket.destroy());
  socket.end(JSON.stringify(argv));
  let output = '';
  socket.setEncoding('utf8');
  try {
    for await (const chunk of socket) output += chunk;
    return JSON.parse(output) as { value?: unknown; code?: string };
  } catch { return { code: 'nativeCommand' }; }
  finally { socket.destroy(); }
}

const tool = {
  name: 'dotvibe',
  description: 'Pass separate CLI arguments. Use ticket show ID, ticket thread ID or ticket comment ID --request-id KEY --text TEXT. Read source with ticket source ID project_files JSON (path, contains, offset optional) or ticket source ID read_source JSON (path required, offset optional). With a workspace grant, use docs list, docs show ID, docs links ID or docs check. Use a new stable key for each note. Never include secrets.',
  inputSchema: { type: 'object', additionalProperties: false, required: ['argv'],
    properties: { argv: { type: 'array', minItems: 2, maxItems: 7, items: { type: 'string' } } } }
};

async function serve(line: string) {
  const request = JSON.parse(line);
  if (request?.jsonrpc !== '2.0' || request.id === undefined) return;
  const { id, method, params } = request;
  const success = (result: unknown) => ({ jsonrpc: '2.0', id, result });
  const failure = (code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') {
    const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
    return success({ protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities: { tools: {} }, serverInfo: { name: 'dotvibe', version: '1' } });
  }
  if (method === 'ping') return success({});
  if (method === 'tools/list') return success({ tools: [tool] });
  if (method !== 'tools/call') return failure(-32601, 'Method not found');
  const args = params?.arguments;
  if (params?.name !== 'dotvibe' || !Array.isArray(args?.argv) || Object.keys(args).length !== 1) {
    return failure(-32602, 'Invalid params');
  }
  const result = await command(args.argv);
  return success({ content: [{ type: 'text', text: JSON.stringify(result.code ? result : result.value) }], isError: !!result.code });
}

const argv = process.argv.slice(2);
if (argv.length === 1 && argv[0] === 'mcp') {
  for await (const line of createInterface({ input: process.stdin })) {
    try {
      const result = await serve(line);
      if (result) console.log(JSON.stringify(result));
    } catch { console.log(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })); }
  }
} else {
  const result = await command(argv);
  if (result.code) process.exitCode = 1;
  console.log(JSON.stringify(result.code ? result : result.value));
}
