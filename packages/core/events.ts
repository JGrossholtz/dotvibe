import type { ServerResponse } from 'node:http';
import type { Message, Thread } from './thread.js';
import type { Turn } from './turns.js';

export type Update = { type: 'board' } | { type: 'ownership' } | { type: 'turn'; turn: Turn } | { type: 'snapshot'; thread: Thread }
  | { type: 'message'; message: Message; state: Omit<Thread, 'messages'> };

export function liveEvents() {
  const clients = new Set<{ ticket?: string; write: (update: Update) => void }>();

  function subscribe(res: ServerResponse, active: () => boolean, ticket?: string, snapshot?: Thread) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    function send(bytes: string) {
      // A slow reader can reconnect with its cursor instead of buffering an unbounded queue.
      if (!active() || res.writableLength > 1024 * 1024) return res.end();
      res.write(bytes);
    }
    const client = {
      ticket, write(update: Update) {
        const id = update.type === 'message' ? 'id: ' + update.message.id + '\n' : '';
        send(id + 'data: ' + JSON.stringify(update) + '\n\n');
      }
    };
    const keepAlive = setInterval(() => send(': keep-alive\n\n'), 15000);
    res.once('close', () => {
      clearInterval(keepAlive);
      clients.delete(client);
    });
    clients.add(client);
    client.write(snapshot ? { type: 'snapshot', thread: snapshot } : { type: 'board' });
  }

  function publish(update: Update, ticket?: string) {
    for (const client of clients) if (client.ticket === ticket) client.write(update);
  }
  return { subscribe, publish };
}
