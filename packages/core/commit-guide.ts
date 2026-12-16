import { readFileSync } from 'node:fs';

export const commitGuide = readFileSync(new URL('../../../templates/agents/commits.md', import.meta.url), 'utf8').trimEnd();
