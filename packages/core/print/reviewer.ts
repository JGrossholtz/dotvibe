// An isolated entry point. Do not import author code, project files or role history here.
import type { ReviewInput } from './review.js';

if (!process.permission || ['fs.read', 'fs.write', 'child', 'worker'].some(scope => process.permission.has(scope))) {
  throw Error('Restricted reviewer required');
}

function examine({ criteria, design, diff, source, tests, focused }: ReviewInput) {
  const size = /Start new pages on (Letter|A[45]) paper/.exec(criteria)?.[1];
  const margin = /Leave at least (\d+) mm/.exec(criteria)?.[1];
  if (!size || !margin || !diff.includes('layout.mjs') || !diff.includes('test/print.test.mjs') ||
      !design.includes('IF-PAGE') || !design.includes('IF-CHECK') || focused.outcome !== 'PASS') return 'invalid';
  if (/policy: .*independent copies/i.test(design)) return 'architecture';
  if (!tests.includes('assert.throws(() => print(') ||
      !focused.cases.some(c => c.level === 'system' && c.name === 'stop a print job below the minimum')) return 'coverage';
  if (!source.includes("size: '" + size + "', margin: " + margin) ||
      !source.includes('margin >= defaults.margin')) return 'code';
  return 'approved';
}

let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;
process.stdout.write(examine(JSON.parse(input)));
