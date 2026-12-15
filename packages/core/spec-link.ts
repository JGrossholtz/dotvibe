import { markerKey } from './markers.js';
export type SpecLocation = { id: string; revision: string; requirement?: string; version?: string };

export function specLink(id: string, requirement?: string | null, revision = 'working', version?: string) {
  return '#spec=' + id + (version ? '&version=' + version : '&revision=' + revision)
    + (requirement ? '&requirement=' + requirement : '');
}

// A saved port identifies an old viewer. Never send a request or a grant to it.
export function parseSpecLink(input: string): SpecLocation | null {
  const match = /^(?:http:\/\/127\.0\.0\.1:\d{1,5}\/)?#(spec=[\w=&.:-]+)$/.exec(input);
  if (!match) return null;
  const values = new URLSearchParams(match[1]);
  const id = markerKey(values.get('spec') ?? '');
  const revision = values.get('revision') ?? 'working';
  const requirement = values.has('requirement') ? markerKey(values.get('requirement')!) : undefined;
  const version = values.get('version') ?? undefined;
  if (!/^SPEC-[A-Za-z0-9][\w-]*$/.test(id)
      || !/^(?:working|[1-9]\d*|[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)
      || ![requirement, version].every(s => s === undefined || /^[A-Za-z0-9][\w-]*$/.test(s))
      || (version && values.has('revision')) || [...values].some(([k]) =>
        !['spec', 'revision', 'requirement', 'version'].includes(k) || values.getAll(k).length > 1)) return null;
  return { id, revision, requirement, version };
}

export function savedSpecLink(input: string) {
  const where = parseSpecLink(input);
  return where && specLink(where.id, where.requirement, where.revision, where.version);
}
