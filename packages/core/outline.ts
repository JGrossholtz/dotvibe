import { Problem } from './errors.js';
import { validPath } from './markers.js';
import type { Report } from './audit.js';

type Goal = {path:string; area:string; outcome:string; source:string};
type Entry = Goal & {report:Report};

type Requirement = {domain?:string; name:string; area:string; outcome:string; file:string; line:number};

function parseGoals(report:Report, verify:(path:string,line:number)=>boolean, structured:boolean, parent?:string): Goal[] {
  const seen = new Set<string>();
  const entries: Goal[] = [];
  function add(path:string, area:string, outcome:string, source:string) {
    const item = [String(entries.length + 1)];
    if (!validPath('REQ',path) || seen.has(path) ||
        (parent ? !path.startsWith(parent + '.') : path.split(':')[1]!.includes('.'))) {
      throw new Problem('outlineName',item);
    }
    if (!area || !outcome || /[\[\]<>\r\n]/.test(area + outcome) || area.includes(' · ')) {
      throw new Problem('outlineText',item);
    }
    const location = /^(.+):([1-9]\d*)$/.exec(source);
    if (!location || !verify(location[1]!, Number(location[2]))) throw new Problem('outlineLocation',item);
    seen.add(path);
    entries.push({path,area,outcome,source});
  }
  if (structured) {
    const rows: Requirement[] = JSON.parse(report.specifications);
    const normalize = (name:string) => name.trim().toUpperCase().replace(/[ _]+/g,'-');
    for (const row of rows) {
      const prefix = parent ? parent + '.' : normalize(row.domain!) + ':';
      const file = row.file.trim().replace(/^\/workspace\//,'').replace(/^\.\//,'');
      add(prefix + normalize(row.name), row.area.trim(), row.outcome.trim(), file + ':' + row.line);
    }
  } else {
    // Older runs with accepted reports keep their original response contract.
    for (const row of report.specifications.split(/\r?\n/)) {
      if (!row.trim()) continue;
      const [path,area,outcome,source,extra] = row.split('|').map(v=>v.trim());
      if (extra !== undefined || !path || !area || !outcome || !source) throw new Problem('outlineInvalid');
      add(path,area,outcome,source);
    }
  }
  if (!entries.length && !parent) throw new Problem('outlineEmpty');
  if (!entries.length && !report.conflicts.trim()) throw new Problem('outlineAtomic');
  return entries;
}

export async function outline(ask:(scope:object)=>Promise<Report>, verify:(path:string,line:number)=>boolean,
  saveOverview:(text:string)=>string, progress:(done:number,total:number)=>void, structured = false) {
  const overview=await ask({task:'overview'});
  const goals=parseGoals(overview,verify,structured);
  if (!/\b(sequenceDiagram|classDiagram|stateDiagram-v2)\b|@startuml/.test(overview.architecture)) {
    throw new Problem('outlineDiagram');
  }
  const file=saveOverview(overview.architecture+'\n\n'+goals.map(g=>'- '+g.path+' — '+g.outcome+' ('+g.source+')').join('\n'));
  const entries:Entry[]=[];
  progress(0,goals.length);
  for (const [i,goal] of goals.entries()) {
    const report=await ask({task:'children',overview:file,parent:goal.path});
    if (!report.architecture.trim()) throw new Problem('outlineDetails');
    entries.push({...goal,report});
    for (const child of parseGoals(report,verify,structured,goal.path)) entries.push({...child,report});
    progress(i+1,goals.length);
  }
  const reports=[...new Set(entries.map(entry=>entry.report))];
  const summary={...overview};
  for (const field of ['tests','gaps','conflicts'] as const) {
    summary[field]=[...new Set([overview,...reports].map(r=>r[field]).filter(Boolean))].join('\n');
  }
  return {entries,summary};
}
