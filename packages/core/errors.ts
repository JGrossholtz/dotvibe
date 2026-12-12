import text from '../../locales/en-US.json' with { type: 'json' };

type ErrorCode = Extract<keyof typeof text, `error.${string}`> extends `error.${infer Code}` ? Code : never;

export class Problem extends Error {
  constructor(readonly code: ErrorCode | 'usage') {
    super(code === 'usage' ? text['cli.usage'] : text[`error.${code}`]);
  }
}
