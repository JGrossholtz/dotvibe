import { presentation } from '../../packages/core/locale.js';

const development = (import.meta as ImportMeta & { env?: { DEV: boolean } }).env?.DEV;
const messages = presentation(navigator.language, {}, development
  ? key => console.warn('Missing translation', key) : undefined);

document.documentElement.lang = messages.locale;
document.title = messages.text['board.pageTitle'];
export const { text, format, instant, locale, number } = messages;
