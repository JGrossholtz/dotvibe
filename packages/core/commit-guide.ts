import { readFileSync } from 'node:fs';

export const commitGuide = readFileSync(new URL('../../../templates/agents/commits.md', import.meta.url), 'utf8').trimEnd();
export const documentationGuide = readFileSync(new URL('../../../templates/agents/documentation.md', import.meta.url), 'utf8').trimEnd();
export const sharedGuides = [commitGuide, documentationGuide].join('\n\n');
