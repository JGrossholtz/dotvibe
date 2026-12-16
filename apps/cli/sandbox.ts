import { stripVTControlCharacters } from 'node:util';
import { documentation } from '../../packages/core/documentation.js';
import { docsArgs } from '../../packages/core/sandbox-cli.js';
import { Problem } from '../../packages/core/errors.js';

// This executable has no project selection, worker connection or mutation API.
try {
  const {json,args} = docsArgs(process.argv.slice(2));
  const result = documentation('/workspace/.vibe').query(args.action,args.id);
  console.log(json ? JSON.stringify(result) : stripVTControlCharacters(result.text ?? JSON.stringify(result,null,2)));
} catch (error) {
  const code = error instanceof Problem ? error.code : 'storage';
  console.error(JSON.stringify({code}));
  process.exitCode = 1;
}
