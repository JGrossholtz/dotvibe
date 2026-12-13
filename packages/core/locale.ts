import english from '../../locales/en-US.json' with { type: 'json' };

type Catalog = typeof english;
type Key = keyof Catalog;
type Values = Record<string, string | number>;
const source = 'en-US';

export function presentation(requested = source, catalogs: Record<string, Partial<Catalog>> = {},
  missing?: (key: Key) => void) {
  let tag: Intl.Locale;
  try { tag = new Intl.Locale(requested); }
  catch { tag = new Intl.Locale(source); }
  const names = [...new Set([tag.baseName, tag.language, source])];
  const available = names.filter(id => id === source || Object.hasOwn(catalogs, id));
  const locale = available[0]!;
  const numbers = new Intl.NumberFormat(locale);
  const plural = new Intl.PluralRules(locale);
  const text = locale === source ? english : new Proxy(english, {
    get(target, key: Key) {
      for (const id of available) {
        if (id === source) break;
        const value = catalogs[id]?.[key];
        if (value && (typeof value === 'string' ? value.trim() : value.one && value.other)) return value;
        missing?.(key);
      }
      return target[key];
    }
  });

  function format(key: Key, values: Values) {
    const message = text[key];
    let template;
    if (typeof message === 'string') template = message;
    else {
      const count = values.count;
      if (typeof count !== 'number' || !Number.isFinite(count)) throw new TypeError(key);
      const rules = message === english[key] && locale !== source ? new Intl.PluralRules(source) : plural;
      const forms: Record<string, string> = message;
      template = forms[rules.select(count)] ?? message.other;
    }
    return template.replace(/\{(\w+)\}/g, (_, name) => {
      const value = values[name];
      if (!Object.hasOwn(values, name) || value === undefined) throw new TypeError(key);
      return typeof value === 'number' ? numbers.format(value) : value;
    });
  }

  function instant(at: string, timeZone: string) {
    return new Intl.DateTimeFormat(locale, {
      timeZone, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit',
      minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short'
    }).format(new Date(at));
  }

  return { locale, text, format, instant, number: numbers.format };
}
