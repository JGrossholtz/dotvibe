import { Problem } from './errors.js';
import { validPath } from './markers.js';
import type { Report } from './audit.js';

type Goal = {path:string; area:string; outcome:string; source:string};
type Entry = Goal & {report:Report};

function parseGoals(report:Report, verify:(path:string,line:number)=>boolean, parent?:string): Goal[] {
  const seen=new Set<string>();
  const entries:Goal[]=[];
  for (const row of report.specifications.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const [path,area,outcome,source,extra]=row.split('|').map(v=>v.trim());
    const location=source && /^(.+):([1-9]\d*)$/.exec(source);
    if (!path || !validPath('REQ',path) || !area || !outcome || !source || !location || extra!==undefined ||
        seen.has(path) || /[\[\]<>]/.test(area+outcome) || area.includes(' · ') ||
        (parent ? !path.startsWith(parent+'.') : path.split(':')[1]!.includes('.')) ||
        !verify(location[1]!, Number(location[2]))) throw new Problem('outlineInvalid');
    seen.add(path);
    entries.push({path,area,outcome,source});
  }
  if (!entries.length && (!parent || !report.conflicts.trim())) throw new Problem('outlineInvalid');
  return entries;
}

export async function outline(ask:(scope:object)=>Promise<Report>, verify:(path:string,line:number)=>boolean,
  saveOverview:(text:string)=>string, progress:(done:number,total:number)=>void) {
  const overview=await ask({task:'overview'});
  const goals=parseGoals(overview,verify);
  if (!/\b(sequenceDiagram|classDiagram|stateDiagram-v2)\b|@startuml/.test(overview.architecture)) {
    throw new Problem('outlineInvalid');
  }
  const file=saveOverview(overview.architecture+'\n\n'+goals.map(g=>'- '+g.path+' — '+g.outcome+' ('+g.source+')').join('\n'));
  const entries:Entry[]=[];
  progress(0,goals.length);
  for (const [i,goal] of goals.entries()) {
    const report=await ask({task:'children',overview:file,parent:goal.path});
    if (!report.architecture.trim()) throw new Problem('outlineInvalid');
    entries.push({...goal,report});
    for (const child of parseGoals(report,verify,goal.path)) entries.push({...child,report});
    progress(i+1,goals.length);
  }
  const reports=[...new Set(entries.map(entry=>entry.report))];
  const summary={...overview};
  for (const field of ['tests','gaps','conflicts'] as const) {
    summary[field]=[...new Set([overview,...reports].map(r=>r[field]).filter(Boolean))].join('\n');
  }
  return {entries,summary};
}
