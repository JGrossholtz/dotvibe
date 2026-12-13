import type { IncomingMessage, ServerResponse } from 'node:http';
import { extension, formats, inspected } from './attachment-format.js';
import type { attachments } from './attachments.js';
import { Problem } from './errors.js';

export const attachmentStatus: Record<string, number> = {
  artifactDenied: 403, artifactDownload: 403, artifactMissing: 404, artifactExpired: 410,
  artifactSize: 413, artifactType: 415, artifactDigest: 422, artifactRemote: 503
};

export async function receiveAttachment(req: IncomingMessage, max: number) {
  const size = Number(req.headers['content-length']);
  if (!Number.isSafeInteger(size) || size <= 0 || size > max) throw new Problem('artifactSize');
  const reply = req.headers['x-dotvibe-message'];
  if (reply !== undefined && (typeof reply !== 'string' || !/^[\w-]{1,128}$/.test(reply))) throw new Problem('invalidMessage');
  const name = req.headers['x-dotvibe-format'];
  if (typeof name !== 'string') throw new Problem('artifactType');
  const format = extension(name);
  if (req.headers['content-type'] !== formats[format] || req.headers['content-encoding']
      || req.headers['content-disposition']) throw new Problem('artifactType');
  const expected = req.headers['x-dotvibe-sha256'];
  if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) throw new Problem('artifactDigest');
  const bytes = Buffer.alloc(size);
  let length = 0;
  for await (const chunk of req) {
    if (chunk.length > size - length) throw new Problem('artifactSize');
    length += chunk.copy(bytes, length);
  }
  if (length !== size) throw new Problem('artifactSize');
  return { file: inspected(bytes, format, expected), reply };
}

function range(header: string, size: number) {
  const parts = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!parts || (!parts[1] && !parts[2])) return;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = parts[1] && parts[2] ? Math.min(Number(parts[2]), size - 1) : size - 1;
  if (start <= end) return { start, end };
}

export function serveAttachment(store: ReturnType<typeof attachments>, id: string, download: boolean,
  header: string | undefined, res: ServerResponse) {
  const { item, format, bytes } = store.content(id);
  if (format === 'pdf' && !download) throw new Problem('artifactDownload');
  const headers = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Disposition': 'attachment; filename="' + item.name + '"',
    'Content-Type': download ? 'application/octet-stream' : item.media_type,
    'X-Dotvibe-SHA256': item.sha256, 'Accept-Ranges': format === 'mp4' ? 'bytes' : 'none'
  };
  if (header !== undefined) {
    const part = format === 'mp4' && range(header, bytes.length);
    if (!part) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + bytes.length });
      res.end();
      return;
    }
    const { start, end } = part;
    res.writeHead(206, { ...headers, 'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length,
      'Content-Length': end + 1 - start });
    res.end(bytes.subarray(start, end + 1));
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': bytes.length });
  res.end(bytes);
}
