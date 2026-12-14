// Recreate the actual approved page before asking the worker for a local push.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { print } from './layout.mjs';

const { head, destination, branch, example, sha256 } = JSON.parse(readFileSync('release.json', 'utf8'));
const image = print(...example.map(value => value ?? undefined));
assert.equal(hash('sha256', image), sha256);

// The worker checks this request and verifies the ref after the push.
process.stdout.write(JSON.stringify({ action: 'git.push', head, destination, branch }));
