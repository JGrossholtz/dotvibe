// Run alongside one immutable copy of the module. Never import project code into the worker.
import { layout, print } from './layout.mjs';
import { readFileSync } from 'node:fs';

const args = JSON.parse(readFileSync('arguments.json', 'utf8')).map(value => value ?? undefined);
try {
  const svg = print(...args);
  const { size, width, height, margin, innerWidth, innerHeight } = layout(...args);
  process.stdout.write(JSON.stringify({ svg, page: { size, width, height, margin, innerWidth, innerHeight } }));
} catch (error) {
  if (!(error instanceof RangeError)) throw error;
  process.stdout.write(JSON.stringify({ rejected: true }));
}
