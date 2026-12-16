import { headingKey } from '../../packages/core/markers.js';
import { lazy, Suspense, createElement, Fragment, useEffect, useRef, type ReactNode } from 'react';
import { Lexer, lexer, type MarkedToken, type Token } from 'marked';
import { text } from './language.js';

const Diagram = lazy(()=>import('./diagram.js'));

// Use the lexer only. Project Markdown must not inject HTML, fetch media or create action URLs.
export function Markdown({ source, anchor, resolve, sections }: {
  sections?: Map<string,()=>void>;
  source: string; anchor: string | null; resolve: (href: string) => string | undefined;
}) {
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!anchor) return;
    const match = article.current?.querySelector<HTMLElement>('[data-selected]');
    match?.focus({ preventScroll: true });
    match?.scrollIntoView({ block: 'center' });
  }, [source, anchor]);
  const mark = (id: string): { 'data-selected'?: boolean; tabIndex?: number } => anchor && id === anchor ? { 'data-selected': true, tabIndex: -1 } : {};
  function nodes(tokens?: Token[]): ReactNode {
    return tokens?.map((t, i) => <Fragment key={i}>{render(t as MarkedToken)}</Fragment>);
  }
  function render(t: MarkedToken): ReactNode {
    switch (t.type) {
      case 'def': case 'space': return null;
      case 'heading': {
        const rule = headingKey(t.text) ?? /^((?:REQ|DV)-[\w-]+) — /.exec(t.text)?.[1];
        return createElement('h' + Math.min(t.depth + 1, 6), mark(rule ?? ''), nodes(t.tokens));
      }
      case 'paragraph':
        if (sections && /^\[(?:SPEC|REQ)-\d+-[\w.:-]+\](?: · .*)?$/.test(t.text)) {
          return <details className="doc-trace"><summary>{text['docs.relatedMarkers']}</summary><p>{nodes(t.tokens)}</p></details>;
        }
        if (sections) {
          const refs=/ \[([^\[\]\n]+:\d+)\]$/.exec(t.text);
          if (refs) return <><p>{nodes(Lexer.lexInline(t.text.slice(0,refs.index)))}</p>
            <details className="doc-trace"><summary>{text['docs.evidence']}</summary><code>{refs[1]}</code></details></>;
        }
        return <p>{nodes(t.tokens)}</p>;
      case 'text': return t.tokens ? nodes(t.tokens) : t.text;
      case 'em': return <em>{nodes(t.tokens)}</em>;
      case 'strong': return <strong>{nodes(t.tokens)}</strong>;
      case 'del': return <del>{nodes(t.tokens)}</del>;
      case 'br': return <br/>;
      case 'hr': return <hr/>;
      case 'escape': case 'html': case 'image': return t.text;
      case 'code': {
        const raw=<pre><code>{t.text}</code></pre>;
        return sections && t.lang==='mermaid' ? <Suspense fallback={raw}>
          <Diagram source={t.text} links={sections}/>
        </Suspense> : raw;
      }
      case 'codespan': return <code>{t.text}</code>;
      case 'blockquote': return <blockquote>{nodes(t.tokens)}</blockquote>;
      case 'checkbox': return <input type="checkbox" checked={t.checked} disabled/>;
      case 'list': return t.ordered ? <ol start={t.start || 1}>{nodes(t.items)}</ol> : <ul>{nodes(t.items)}</ul>;
      case 'list_item': return <li>{nodes(t.tokens)}</li>;
      case 'link': {
        const href = resolve(t.href);
        if (href) return <a href={href}>{nodes(t.tokens)}</a>;
        if (/^https?:\/\//i.test(t.href)) return <a href={t.href} target="_blank" rel="noopener noreferrer">{nodes(t.tokens)}</a>;
        return nodes(t.tokens);
      }
      case 'table': return <div className="spec-table"><table>
        <thead><tr>{t.header.map((c, i) => <th key={i}>{nodes(c.tokens)}</th>)}</tr></thead>
        <tbody>{t.rows.map((row, i) => <tr key={i} {...mark(row[0]?.text ?? '')}>
          {row.map((c, j) => <td key={j}>{nodes(c.tokens)}</td>)}
        </tr>)}</tbody>
      </table></div>;
    }
  }
  try {
    return <article ref={article} className="spec-prose">{nodes(lexer(source))}</article>;
  } catch {
    return <p role="alert">{text['docs.markdownError']}</p>;
  }
}
