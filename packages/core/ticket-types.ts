export const standardTypes = ['feature', 'bug', 'documentation'];
export const taskTypes = [...standardTypes, 'prototype'];

export function standardType(value: unknown): value is string {
  return typeof value === 'string' && standardTypes.includes(value);
}
