export const epicColors = ['teal', 'blue', 'lavender', 'rose', 'amber', 'sage'] as const;
export type EpicColor = typeof epicColors[number];

export function isEpicColor(value: unknown): value is EpicColor {
  return epicColors.some(color => color === value);
}

export function epicColor(id: string, value?: unknown): EpicColor {
  if (isEpicColor(value)) return value;
  let index = 0;
  for (const char of id) index = (index * 31 + char.charCodeAt(0)) % epicColors.length;
  return epicColors[index]!;
}
