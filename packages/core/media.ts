export const formats = { txt: 'text/plain', png: 'image/png', pdf: 'application/pdf', mp4: 'video/mp4' } as const;
export type Format = keyof typeof formats;

export function formatFor(mime: string) {
  return (Object.keys(formats) as Format[]).find(id => formats[id] === mime);
}
