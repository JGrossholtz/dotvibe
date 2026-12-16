// Markdown keeps the descriptive path. Machine references use only the immutable key.
const level = '[A-Z0-9]+(?:-[A-Z0-9]+)*';
const branch = level + '(?:\\.' + level + ')?';
const spec = new RegExp('^' + branch + '$');
const req = new RegExp('^' + branch + ':' + branch + '$');
export type MarkerKind = 'REQ' | 'SPEC';
export const markerPathLimit = 78;
export function validPath(kind: MarkerKind, path: string) {
  return path.length <= markerPathLimit && !/^(?:REQ|SPEC)-\d+-/.test(path) && (kind === 'SPEC' ? spec : req).test(path);
}

export function markerKey(value: string) {
  const name = value.startsWith('[') && value.endsWith(']') ? value.slice(1,-1) : value;
  const match = /^(SPEC|REQ)-(\d{4}|[1-9]\d{4,})-(.+)$/.exec(name);
  if (!match || match[2] === '0000' || !validPath(match[1] as MarkerKind, match[3]!)) return value;
  return match[1] + '-' + match[2];
}

export function headingKey(line: string) {
  const token = /^(?:\[([^\]]+)\]|([\w-]+)) — /.exec(line);
  const name = token?.[1] ?? token?.[2];
  if (!name) return;
  const key = markerKey(name);
  if ((key !== name && key.startsWith('REQ-')) || /^REQ-[A-Z0-9]+-\d+$/.test(name)) return key;
}

export function fallbackPath(area: string, outcome: string) {
  const words = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().match(/[A-Z0-9]+/g)?.slice(0, 3).join('-').slice(0, 24).replace(/-$/, '') || 'OTHER';
  const action = outcome.replace(/\b(?:an?|the|is|are|can|will|must|shall|to|customers?|users?|see|les?|la|des?|une?|peut|doit)\b/gi, ' ');
  return area.split(' / ').slice(0,2).map(words).join('.') + ':' + words(action);
}

// Existing discovery drafts have only the English marker and a full outcome.
export function requirementHeading(id:string) {
  const words = id.split(/[:.]/).at(-1)!.split('-').slice(0,10).join(' ').toLowerCase();
  return words.charAt(0).toUpperCase()+words.slice(1);
}
