// Checks run in order. A nonzero exit stops deployment before any Git write.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layout } from './layout.mjs';

const { example } = JSON.parse(readFileSync('release.json', 'utf8'));
const page = layout(...example.map(value => value ?? undefined));
assert.ok(page.innerWidth > 0 && page.innerHeight > 0);
assert.ok(page.innerWidth <= page.width && page.innerHeight <= page.height);
