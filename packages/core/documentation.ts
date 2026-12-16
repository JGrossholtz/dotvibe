import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Problem } from './errors.js';
import { markerKey } from './markers.js';
import { specSource, specifications } from './requirements.js';
import { specTree } from './spec-tree.js';
import { exists } from './tickets.js';
import { readKnowledge } from './workflow.js';

type Section = { title: string; level: number; line: number; end: number; ids: string[] };
export function technical(root: string, edits = new Map<string,string>()) {
  const files: {file: string; source: string; sections: Section[]}[] = [];
  if (!exists(root,'directory') || !exists(join(root,'docs'),'directory')) return files;
  function walk(dir: string) {
    if (!exists(join(root,dir),'directory')) return;
    for (const entry of readdirSync(join(root,dir),{withFileTypes:true})) {
      const file = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(file);
      if (!entry.isFile() || !file.endsWith('.md')) continue;
      const source = edits.get(file) ?? readKnowledge(root,file);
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
          const part = {title:heading?.[2] ?? entry.name,level,line,end:lines.length,ids:[]};
          stack.push(part);
          sections.push(part);
        }
        for (const ref of raw.matchAll(/\[((?:SPEC|REQ)-[\w.:-]+|DV-[A-Z]+-\d+)\]/g)) {
          const id = markerKey(ref[1]!);
          const ids = sections.at(-1)!.ids;
          if (!ids.includes(id)) ids.push(id);
        }
      }
      files.push({file,source,sections});
    }
  }
  walk('docs/arch');
  walk('docs/detailed_design');
  return files;
}

// The CLI and analyst share a read model. An edit buffer is visible only to its author.
export function documentation(root: string, edits = new Map<string,string>()) {
  const tree = specTree(exists(root,'directory') ? [...specifications(root)].map(src=>{
    const edit = edits.get(src.file);
    if (edit === undefined) return src;
    const updated = specSource(src.file,edit);
    if (!updated) throw new Problem('specInvalid');
    return updated;
  }) : []);
  const files = technical(root,edits);
  const design = files.flatMap(({file,sections,source})=>{
    const lines = source.split('\n');
    return sections.filter(s=>s.ids.length).map(s=>({
      file, title:s.title, line:s.line+1, ids:s.ids, read:()=>lines.slice(s.line,s.end).join('\n')
    }));
  });
  const specs = tree.list().specs.map(({id,title,file,parent,requirements})=>{
    const refs = new Set(requirements.map(r=>r.id));
    const body = tree.docs.get(id)!.body;
    for (const match of body.matchAll(/\[((?:REQ-[\w.:-]+|DV-[A-Z]+-\d+))\]/g)) refs.add(markerKey(match[1]!));
    return {id,title,file,parent,requirements:[...refs]};
  });
  function query(action: string, key = '') {
    if (action === 'list') return {specs,technical:files.map(f=>f.file)};
    if (action === 'check') {
      const refs = new Set(design.flatMap(section=>section.ids));
      const all = new Set([...refs,...specs.flatMap(s=>s.requirements)]);
      return {unresolved:[...all].filter(id=>!tree.docs.has(id) && !tree.owners.has(id)),
        withoutDesign:[...tree.owners.keys()].filter(id=>!refs.has(id))};
    }
    const id = markerKey(key.replace(/^\[([^\]]+)\]$/,'$1'));
    const doc = tree.show(id);
    const rule = doc.requirements.find(r=>r.id===id);
    if (action === 'show') return {id,spec:doc.id,file:doc.file,text:rule?.text ?? doc.body};
    if (action !== 'links') throw new Problem('invalidRequest');
    const requirements = rule ? [id] : specs.find(s=>s.id===doc.id)!.requirements;
    const related = rule ? specs.filter(s=>s.requirements.includes(id)).map(s=>s.id) : [doc.id];
    const linked = new Set([id,...requirements]);
    return {spec:doc.id,specs:related,parent:doc.parent,children:doc.children.map(c=>c.id),requirements,
      technical:design.filter(s=>s.ids.some(ref=>linked.has(ref))).map(({read,...s})=>({...s,text:read()}))};
  }
  return {query,tree,files};
}
