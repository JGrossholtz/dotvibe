import { markerKey } from './markers.js';

export type Section = { title: string; level: number; line: number; end: number; ids: string[] };
export function technicalSections(source: string, name: string) {
  const lines = source.split('\n');
  const sections: Section[] = [];
  const stack: Section[] = [];
  let fence = '';
  for (const [line,raw] of lines.entries()) {
    if (fence) {
      if (raw.trim().startsWith(fence)) fence = '';
      continue;
    }
    fence = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1] ?? '';
    if (fence) continue;
    const heading = /^(#{1,6})\s+(.+)/.exec(raw);
    if (heading || !sections.length) {
      const level = heading?.[1]?.length ?? 0;
      while (stack.length && stack.at(-1)!.level >= level) stack.pop()!.end = line;
      const part = {title:heading?.[2] ?? name,level,line,end:lines.length,ids:[]};
      stack.push(part);
      sections.push(part);
    }
    for (const ref of raw.matchAll(/\[((?:SPEC|REQ)-[\w.:-]+|DV-[A-Z]+-\d+)\]/g)) {
      const id = markerKey(ref[1]!);
      const ids = sections.at(-1)!.ids;
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return sections;
}

// The overview and one or more detail reports can describe the same block.
// Keep introductions above the first subsection and retain all nested content.
export function groupModules(source: string, sections = technicalSections(source, '')) {
  const chapters = sections.filter(s => s.level === 2);
  const key = (s: Section) => s.title.trim().toLowerCase();
  if (new Set(chapters.map(key)).size === chapters.length) return source;
  if (sections.some(s => s.level === 1 && s.line > chapters[0]!.line)) return source;
  const lines = source.split('\n');
  const groups = new Map<string, { heading: string; intros: string[]; details: string[] }>();
  for (const [index, chapter] of sections.entries()) {
    if (chapter.level !== 2) continue;
    const group = groups.get(key(chapter)) ?? { heading: lines[chapter.line]!, intros: [], details: [] };
    const first = Math.min(sections[index + 1]?.line ?? chapter.end, chapter.end);
    group.intros.push(lines.slice(chapter.line + 1, first).join('\n').trimEnd());
    group.details.push(lines.slice(first, chapter.end).join('\n').trimEnd());
    groups.set(key(chapter), group);
  }
  const prefix = lines.slice(0, chapters[0]!.line).join('\n').trimEnd();
  return [prefix, ...[...groups.values()].flatMap(g => [g.heading, ...g.intros, ...g.details])]
    .filter(Boolean).join('\n\n') + '\n';
}
