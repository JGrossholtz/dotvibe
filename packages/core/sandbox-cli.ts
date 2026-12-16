import { fileURLToPath } from 'node:url';
import { Problem } from './errors.js';

export const sandboxBin = '/opt/dotvibe/bin';
export const sandboxCli = sandboxBin + '/dotvibe';

// Mount only the documentation reader and the worker's Node runtime. Never
// depend on an npm link or the host's PATH inside a fresh namespace.
export function cliMounts(paths: string[] = ['/usr/bin']) {
  const reader = fileURLToPath(new URL('../../sandbox/dotvibe',import.meta.url));
  return ['--ro-bind',process.execPath,'/opt/dotvibe/node','--ro-bind',reader,sandboxCli,
    '--setenv','PATH',[sandboxBin,...paths].join(':')];
}

export function docsArgs(argv: string[]) {
  const json = argv.at(-1)==='--json';
  const [resource,action,id,...extra] = json ? argv.slice(0,-1) : argv;
  if (resource!=='docs' || !action || extra.length ||
      !(['list','check'].includes(action) ? id===undefined :
        ['show','links'].includes(action) && !!id && !id.startsWith('-'))) throw new Problem('invalidRequest');
  return {json,args:{action,...(id && {id})}};
}
