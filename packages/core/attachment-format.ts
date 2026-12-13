import { hash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { Problem } from './errors.js';

export const maxBytes = 16 * 1024 * 1024;
export const formats = { txt: 'text/plain', png: 'image/png', pdf: 'application/pdf', mp4: 'video/mp4' } as const;
export type Format = keyof typeof formats;

export function extension(value: string): Format {
  const name = value.toLowerCase();
  if (!Object.hasOwn(formats, name)) throw new Problem('artifactType');
  return name as Format;
}

function png(bytes: Buffer) {
  if (!bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return false;
  let data = false;
  for (let start = 8; start + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(start);
    const type = bytes.toString('latin1', start + 4, start + 8);
    const end = start + length + 8;
    if (end + 4 > bytes.length || crc32(bytes.subarray(start + 4, end)) !== bytes.readUInt32BE(end)) return false;
    if (start === 8) {
      if (type !== 'IHDR' || length !== 13) return false;
      const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
      if (!width || !height || width * height > 16_777_216 || width > 8192 || height > 8192) return false;
    } else if (type === 'IHDR' || type === 'acTL') return false;
    if (type === 'IDAT' && length) data = true;
    if (type === 'IEND') return !length && end + 4 === bytes.length && data;
    start = end + 4;
  }
  return false;
}

// Check top-level box boundaries and MP4 brands. The viewer handles codec support separately.
function mp4(bytes: Buffer) {
  let movie = false, media = false;
  for (let start = 0; start < bytes.length;) {
    if (start + 8 > bytes.length) return false;
    let size = bytes.readUInt32BE(start), header = 8;
    const type = bytes.toString('latin1', start + 4, start + 8);
    if (size === 1) {
      if (start + 16 > bytes.length) return false;
      size = Number(bytes.readBigUInt64BE(start + 8));
      header = 16;
    } else if (!size) size = bytes.length - start;
    if (size < header || start + size > bytes.length) return false;
    if (!start) {
      if (type !== 'ftyp' || header !== 8 || size < 16 || size % 4) return false;
      let brand = false;
      for (let i = 8; i < size; i += 4) {
        if (i !== 12 && bytes.toString('latin1', i, i + 3) === 'mp4') { brand = true; break; }
      }
      if (!brand) return false;
    }
    if (type === 'moov' && size > header) movie = true;
    if (type === 'mdat' && size > header) media = true;
    start += size;
  }
  return movie && media;
}

function matches(bytes: Buffer, format: Format) {
  if (format === 'png') return png(bytes);
  if (format === 'mp4') return mp4(bytes);
  if (format === 'pdf') return /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString('latin1', 0, 12))
    && /%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1'));
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return !text.startsWith('%PDF-') && !/[\x00-\x08\x0b\x0e-\x1f\x7f]/.test(text);
  } catch { return false; }
}

export function inspected(bytes: Buffer, format: Format, expected?: string) {
  if (!bytes.length || bytes.length > maxBytes) throw new Problem('artifactSize');
  const sha256 = hash('sha256', bytes);
  if (expected !== undefined && expected !== sha256) throw new Problem('artifactDigest');
  if (!matches(bytes, format)) throw new Problem('artifactType');
  return { bytes, format, sha256 };
}

// Open the same ordinary file that was inspected. Bound the read even if another writer grows it.
export function readBounded(path: string) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info?.isFile() || info.nlink !== 1) throw new Problem('unsafePath');
  if (info.size <= 0 || info.size > maxBytes) throw new Problem('artifactSize');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const checked = fstatSync(fd);
    if (!checked.isFile() || checked.dev !== info.dev || checked.ino !== info.ino || checked.nlink !== 1
        || checked.size !== info.size) throw new Problem('unsafePath');
    const data = Buffer.alloc(info.size);
    for (let offset = 0; offset < data.length;) {
      const n = readSync(fd, data, offset, data.length - offset, offset);
      if (!n) throw new Problem('artifactDigest');
      offset += n;
    }
    const after = fstatSync(fd);
    if (info.size !== after.size || info.ctimeMs !== after.ctimeMs) throw new Problem('artifactDigest');
    return data;
  } finally { closeSync(fd); }
}
