import { Problem } from './errors.js';
import { markerPathLimit, validPath } from './markers.js';
import type { Report } from './audit.js';

type Verify = (file:string,line:number,item:number)=>string;
type Goal = {path:string; area:string; outcome:string; source:string};
type Entry = Goal & {report:Report};

type Requirement = {domain?:string; name:string; area:string; outcome:string; file:string; line:number};

const childLimit = (parent:string) => Math.max(0,markerPathLimit - parent.length - 1);

export function nameRules(parent?:string) {
  const limits = parent
    ? 'Supply only the child name, at most ' + childLimit(parent) + ' characters including hyphens. The worker adds the parent and dot.'
    : 'Use DOMAIN or DOMAIN.TOPIC. Keep DOMAIN[.TOPIC]:NAME within ' + markerPathLimit + ' characters and leave room for a dot and child name.';
  return limits + ' Use unique UPPER-KEBAB-CASE names with ASCII letters and digits. Before submitting, call check_requirement_names with all sibling items together and correct any errors.';
}

function validatePath(path:string, seen:Set<string>, parent?:string) {
  const item = String(seen.size + 1);
  if (path.length > markerPathLimit) {
    if (parent) throw new Problem('outlineChildLength',[item,String(path.length-parent.length-1),String(childLimit(parent))]);
    throw new Problem('outlinePathLength',[item,String(path.length),String(markerPathLimit)]);
  }
  if (!validPath('REQ',path) ||
      (parent ? !path.startsWith(parent + '.') : path.split(':')[1]!.includes('.'))) {
    throw new Problem('outlineFormat',[item]);
  }
  if (seen.has(path)) throw new Problem('outlineDuplicate',[item]);
  seen.add(path);
}

function structuredPaths(rows:unknown, parent?:string) {
  if (!Array.isArray(rows)) throw new Problem('outlineInvalid');
  const seen = new Set<string>();
  const normalize = (name:string) => name.trim().toUpperCase().replace(/[ _]+/g,'-');
  return rows.map(row=>{
    if (typeof row?.name!=='string' || (!parent && typeof row.domain!=='string')) {
      throw new Problem('outlineFormat',[String(seen.size+1)]);
    }
    const prefix = parent ? parent + '.' : normalize(row.domain) + ':';
    const path = prefix + normalize(row.name);
    validatePath(path,seen,parent);
    return path;
  });
}

export function checkNames(items:unknown, parent?:string) {
  try {
    structuredPaths(items,parent);
    return {valid:true};
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return {valid:false,reason:error.message};
  }
}

function parseGoals(report:Report, verify:Verify, structured:boolean, parent?:string): Goal[] {
  const entries: Goal[] = [];
  function add(path:string, area:string, outcome:string, file:string, line:number) {
    const item = [String(entries.length + 1)];
    if (!area || !outcome || /[\[\]<>\r\n]/.test(area + outcome) || area.includes(' · ')) {
      throw new Problem('outlineText',item);
    }
    const source = verify(file,line,entries.length + 1);
    entries.push({path,area,outcome,source});
  }
  if (structured) {
    const rows: Requirement[] = JSON.parse(report.specifications);
    const paths = structuredPaths(rows,parent);
    for (const [i,row] of rows.entries()) {
      add(paths[i]!, row.area.trim(), row.outcome.trim(), row.file, row.line);
    }
  } else {
    // Older runs with accepted reports keep their original response contract.
    const seen = new Set<string>();
    for (const row of report.specifications.split(/\r?\n/)) {
      if (!row.trim()) continue;
      const [path,area,outcome,source,extra] = row.split('|').map(v=>v.trim());
      if (extra !== undefined || !path || !area || !outcome || !source) throw new Problem('outlineInvalid');
      const location = /^(.+):([1-9]\d*)$/.exec(source);
      if (!location) throw new Problem('outlineLocation',[String(entries.length + 1)]);
      validatePath(path,seen,parent);
      add(path,area,outcome,location[1]!,Number(location[2]));
    }
  }
  if (!entries.length && !parent) throw new Problem('outlineEmpty');
  if (!entries.length && !report.conflicts.trim()) throw new Problem('outlineAtomic');
  return entries;
}

export async function outline(ask:(scope:{task:string; overview?:string; parent?:string})=>Promise<Report>, verify:Verify,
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
