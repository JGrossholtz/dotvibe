import { docsArgs, sandboxBin, sandboxCli } from './sandbox-cli.js';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmdirSync } from 'node:fs';
import { createServer, type Socket } from 'node:net';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';

type Command = { action: 'source'; tool: string; args: Record<string, unknown> } | { action: 'show' | 'thread' } | { action: 'comment'; key: string; text: string };

function parse(ticket: string, value: unknown): Command {
  if (!Array.isArray(value) || !value.every(arg => typeof arg === 'string')) throw new Problem('invalidRequest');
  const [resource, action, id, flag, key, label, text] = value;
  if (resource === 'docs') return { action:'source', tool:'documentation', args:docsArgs(value).args };
  if (resource !== 'ticket' || id !== ticket) throw new Problem('invalidRequest');
  if (value.length === 5 && action === 'source' && (flag === 'project_files' || flag === 'read_source' || flag === 'workspace_shell')) {
    const args = JSON.parse(key!);
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Problem('invalidRequest');
    return { action, tool: flag, args };
  }
  if (value.length === 3 && (action === 'show' || action === 'thread')) return { action };
  if (value.length !== 7 || action !== 'comment' || flag !== '--request-id' || label !== '--text'
      || !key || !/^[\w-]{1,64}$/.test(key) || !text?.trim() || Array.from(text).length > 4000
      || sensitive(text) || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) throw new Problem('invalidRequest');
  return { action, key, text };
}

// Give the isolated process one short-lived socket. It never sees the worker token or a caller-selected URL.
export async function nativeChannel(ticket: string, invoke: (command: Command) => unknown) {
  const client = readFileSync(new URL('../../apps/cli/scoped.js', import.meta.url));
  const root = mkdtempSync('/tmp/dotvibe-native-');
  const sockets = new Set<Socket>();
  const server = createServer({ allowHalfOpen: true }, socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    socket.setTimeout(35000, () => socket.destroy());
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', chunk => {
      data += chunk;
      if (data.length > 32768) socket.destroy();
    });
    socket.once('end', async () => {
      if (!server.listening || socket.destroyed) return;
      try {
        socket.end(JSON.stringify({ value: await invoke(parse(ticket, JSON.parse(data))) }));
      } catch (error) {
        socket.end(JSON.stringify({ code: error instanceof Problem ? error.code : 'nativeCommand' }));
      }
    });
  });
  server.maxConnections = 4;
  try {
    server.listen(root + '/commands');
    await once(server, 'listening');
  } catch {
    rmdirSync(root);
    throw new Problem('nativeCommand');
  }
  async function close() {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    for (const socket of sockets) socket.destroy();
    await closed;
    rmdirSync(root);
  }
  return {
    root, close, client,
    mounts: (fd: number) => ['--ro-bind', root, '/run/dotvibe', '--perms', '0555', '--ro-bind-data', String(fd), sandboxCli,
      '--symlink', sandboxCli, '/usr/bin/dotvibe', '--setenv', 'PATH', sandboxBin + ':/usr/bin']
  };
}
