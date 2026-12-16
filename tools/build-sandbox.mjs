import { chmodSync } from 'node:fs';
import { build } from 'vite';

// Use a single executable so workspace shells need no npm dependency tree.
await build({
  configFile:false,
  publicDir:false,
  ssr:{noExternal:true},
  build:{
    ssr:'apps/cli/sandbox.ts',
    target:'node22',
    outDir:'dist/sandbox',
    emptyOutDir:true,
    license:{fileName:'notices.txt'},
    rolldownOptions:{output:{format:'es',entryFileNames:'dotvibe',banner:'#!/opt/dotvibe/node'}}
  }
});
chmodSync('dist/sandbox/dotvibe',0o755);
