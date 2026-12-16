import { cliMounts } from './sandbox-cli.js';
import { documentation } from './documentation.js';
import { parse, stringify } from 'yaml';
import { workerPaths } from './paths.js';
import { exists, writeAtomic } from './tickets.js';
import { readKnowledge } from './workflow.js';
import { execFile } from 'node:child_process';
import { hash } from 'node:crypto';
import { realpathSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { sensitive, type AgentTools } from './codex.js';
import { Problem } from './errors.js';
import { commonDir, git } from './git.js';
import { bwrap, policy, requireIsolation } from './isolation.js';
import { agentTool } from './project-sources.js';
import type { Project } from './tickets.js';
import { contains } from './worker.js';

export type Sandbox = { paths: string[]; extra: string[] };
export function sandboxSettings(db: DatabaseSync, project: Project, home: string) {
  const key = JSON.stringify([project.repo,project.knowledge]);
  const locations = workerPaths(home);
  const file = join(locations.config,'sandbox.yaml');
  db.exec('CREATE TABLE IF NOT EXISTS sandbox_settings (project TEXT PRIMARY KEY, settings TEXT NOT NULL)');
  function directory(path: string) {
    if (!isAbsolute(path) || /[:\x00-\x1f]/.test(path)) throw new Problem('sandboxPath');
    let dir;
    try {
      dir = realpathSync(path);
      if (!statSync(dir).isDirectory()) throw Error();
    } catch { throw new Problem('sandboxPath'); }
    if (['/','/home','/usr','/var','/etc','/tmp','/var/tmp','/opt','/run','/root',homedir()].includes(dir)
        || ['/proc','/dev','/sys','/run','/private','/workspace','/opt/dotvibe',home,locations.config,locations.state,locations.runtime,locations.cache,project.repo,project.knowledge,
          ...['.ssh','.gnupg','.codex','.claude','.aws','.config'].map(d => join(homedir(),d))]
          .some(root => contains(root,dir) || contains(dir,root))) throw new Problem('sandboxPath');
    return dir;
  }
  function options() {
    const paths = new Set<string>();
    for (const dir of (process.env.PATH ?? '').split(':')) {
      try { paths.add(directory(dir)); } catch { /* Skip missing and private entries. */ }
    }
    return [...paths];
  }
  function current(): Sandbox | undefined {
    if (locations.layout === 'xdg') {
      if (!exists(file,'file')) return undefined;
      try {
        const saved = parse(readKnowledge(locations.config,'sandbox.yaml'),{maxAliasCount:0});
        if (saved.schema_version !== 1 || !Array.isArray(saved.paths) || !Array.isArray(saved.extra)
            || saved.paths.length+saved.extra.length>64) throw new Problem('sandboxPath');
        return {paths:saved.paths.map(directory),extra:saved.extra.map(directory)};
      } catch { throw new Problem('sandboxPath'); }
    }
    const row = db.prepare('SELECT settings FROM sandbox_settings WHERE project=?').get(key);
    return row && JSON.parse(String(row.settings));
  }
  function save(paths: unknown, extra: unknown): Sandbox {
    requireIsolation();
    const available = options();
    if (!Array.isArray(paths) || !Array.isArray(extra) || paths.length+extra.length>64 ||
        !paths.every(p=>available.includes(p)) || !extra.every(p=>typeof p==='string')) throw new Problem('sandboxPath');
    const config = {paths:[...new Set(paths.map(directory))],extra:[...new Set(extra.map(directory))]};
    if (locations.layout === 'xdg') writeAtomic(file,stringify({schema_version:1,...config}));
    else db.prepare('INSERT OR REPLACE INTO sandbox_settings VALUES (?,?)').run(key,JSON.stringify(config));
    return config;
  }
  function view() {
    const config = current();
    const available = options();
    return {config,available,revision: hash('sha256', JSON.stringify([key,available,config]))};
  }
  return {current,save,view};
}

// Execute commands in a separate mount namespace. Provider login files and network
// belong to the transport and never enter the shell.
export function workspaceTools(config: Sandbox, path: string, repo: string, existing?: AgentTools, ticket?: string): AgentTools {
  const shell = agentTool('workspace_shell',
    'Run a shell command at the root of the full read-only ticket checkout. Use git, source files and tests directly. Read checkout documentation with dotvibe docs list, dotvibe docs show ID, dotvibe docs links ID or dotvibe docs check. Append --json for structured output. Read /ticket for the current ticket when present. Private /tmp lasts one command. Network is offline.',
    {command:{type:'string'}},['command']);
  const localDocs = !existing?.tools.some(tool=>tool.name==='documentation');
  const docs = agentTool('documentation','Read checkout docs. Use list, show by ID, links by ID or check for missing links.',
    {action:{type:'string',enum:['list','show','links','check']},id:{type:'string'}},['action']);
  return {
    tools: [...(existing?.tools ?? []),shell,...(localDocs?[docs]:[])],
    call(name,args) {
      if (localDocs && name==='documentation') {
        if (realpathSync(path)!==path || commonDir(path)!==commonDir(repo)) throw new Problem('workspaceMismatch');
        const result = documentation(join(path,'.vibe')).query(String(args.action),String(args.id ?? ''));
        if (sensitive(JSON.stringify(result))) throw new Problem('privateInput');
        return result;
      }
      if (name!=='workspace_shell') {
        if (!existing) throw new Problem('providerScope');
        return existing.call(name,args);
      }
      const cmd=args.command;
      if (typeof cmd!=='string' || cmd.length>16000 || cmd.includes('\0')) throw new Problem('invalidRequest');
      const main=commonDir(repo);
      if (realpathSync(path)!==path || commonDir(path)!==main) throw new Problem('workspaceMismatch');
      const dirs=[...new Set([...config.paths,...config.extra])];
      for (const dir of dirs) if (realpathSync(dir)!==dir || contains('/opt/dotvibe',dir) || contains(dir,'/opt/dotvibe')) throw new Problem('sandboxPath');
      const mounts=[path,main,...dirs].flatMap(dir=>['--ro-bind',dir,dir]);
      if (ticket && realpathSync(ticket)===ticket) mounts.push('--ro-bind',ticket,'/ticket');
      const argv=[...policy,'--proc','/proc','--dev','/dev','--tmpfs','/tmp','--dir','/private',
        '--ro-bind','/bin/sh','/bin/sh',...mounts,'--ro-bind',path,'/workspace',...cliMounts(dirs),
        '--setenv','HOME','/private','--setenv','GIT_OPTIONAL_LOCKS','0','--setenv','LANG','C.UTF-8',
        '--chdir',path,'--remount-ro','/','--','/bin/sh','-c',cmd];
      return new Promise((ok,fail)=>execFile(bwrap,argv,{env:{},timeout:30000,killSignal:'SIGKILL',maxBuffer:128*1024},
        (error,stdout,stderr)=>{
          const output=stdout+stderr;
          if (sensitive(output)) return fail(new Problem('privateInput'));
          ok({exit:error ? error.code ?? 1 : 0,output});
        }).stdin?.end());
    }
  };
}

// Prepare from local Git objects only. Never fetch, switch the user's checkout or
// follow a URL from .gitmodules. A retry verifies each previously created tree.
export function populateModules(repo: string, checkout: string, selected?: Set<string>, prefix='') {
  const tree=git(checkout,['ls-tree','-rz','HEAD'],{maxBuffer:32*1024*1024});
  if (tree===null) throw new Problem('inventoryRead');
  for (const entry of tree.split('\0')) {
    if (!entry.startsWith('160000 ')) continue;
    const match=/^160000 commit ([a-f0-9]+)\t(.+)$/.exec(entry);
    if (!match) throw new Problem('unsafePath');
    const name=match[2]!;
    if (selected && !selected.has(prefix+name)) continue;
    const source=join(repo,name), target=join(checkout,name);
    if (!contains(checkout,target) || !existsSync(join(source,'.git')) || realpathSync(source)!==source ||
        realpathSync(target)!==target) throw new Problem('workspaceMismatch');
    if (!existsSync(join(target,'.git')) &&
        git(source,['worktree','add','--detach',target,match[1]!],{})===null) throw new Problem('workspaceCreate');
    if (commonDir(source)!==commonDir(target) || git(target,['rev-parse','HEAD'])!==match[1]) throw new Problem('workspaceMismatch');
    populateModules(source,target,selected,prefix+name+'/');
  }
}

export function readMounts(repo:string,path:string) {
  const main=commonDir(repo);
  if (realpathSync(path)!==path || commonDir(path)!==main) throw new Problem('workspaceMismatch');
  return ['--ro-bind',path,'/workspace','--ro-bind',main,main];
}
