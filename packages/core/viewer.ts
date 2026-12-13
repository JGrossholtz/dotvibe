import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { Problem } from './errors.js';

export function viewerGrants() {
  type Scope = boolean | 'print';
  type Grant = { until: number; allowSpec: Scope };
  const codes = new Map<string, Grant>();
  const sessions = new Map<string, Grant>();
  function issue(store: Map<string, Grant>, lifetime: number, allowSpec: Scope) {
    for (const [id, grant] of store) if (grant.until <= Date.now()) store.delete(id);
    const token = randomBytes(32).toString('base64url');
    store.set(token, { until: Date.now() + lifetime, allowSpec });
    return token;
  }
  return {
    link: (url: string, allowSpec: Scope = false) => url + '/#connect=' + issue(codes, 120000, allowSpec),
    exchange(code: string) {
      const grant = codes.get(code);
      codes.delete(code);
      if (grant && grant.until > Date.now()) return issue(sessions, 8 * 60 * 60 * 1000, grant.allowSpec);
    },
    active(header?: string, requireSpec: Scope = false) {
      const grant = header?.startsWith('Bearer ') && sessions.get(header.slice(7));
      return !!grant && grant.until > Date.now() && (!requireSpec || grant.allowSpec === requireSpec);
    }
  };
}

const content: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml'
};

export function viewerAsset(route: string, res: ServerResponse) {
  const file = route === '/' ? 'index.html' : route.slice(1);
  if (file !== 'index.html' && file !== 'assets/notices.txt' && !/^assets\/[\w.-]+\.(js|css|woff2|svg)$/.test(file)) return false;
  try {
    const bytes = readFileSync(new URL('../../viewer/' + file, import.meta.url));
    res.writeHead(200, {
      'Content-Type': content[extname(file)]!, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; img-src 'self' data: blob:; media-src blob:"
    });
    res.end(bytes);
    return true;
  } catch {
    return false;
  }
}

export async function jsonBody(req: IncomingMessage, maxBytes = 128 * 1024): Promise<Record<string, unknown>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new Problem('invalidRequest');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Problem('invalidRequest');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // Drop the input to keep user content out of errors.
  }
  throw new Problem('invalidRequest');
}
