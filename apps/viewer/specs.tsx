import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, FileText, Search } from 'lucide-react';
import type { currentSpecs } from '../../packages/core/spec-tree.js';
import type { specHistory } from '../../packages/core/spec-history.js';
import { request } from './api.js';
import { text } from './language.js';
import { Markdown } from './markdown.js';
import { CopyButton } from './shared.js';
import './specs.css';

type Index = ReturnType<ReturnType<typeof currentSpecs>['list']>;
type Row = Index['specs'][number];
type Document = ReturnType<ReturnType<typeof specHistory>['show']>;
type Location = { id: string; revision: string; requirement?: string; version?: string };
type Props = { refresh: number; open: (id: string) => void };

function readLink() {
  const values = new URLSearchParams(location.hash.slice(1));
  if (!values.has('spec')) return;
  const id = values.get('spec')!;
  const revision = values.get('revision') ?? 'working';
  const requirement = values.get('requirement') ?? undefined;
  const version = values.get('version') ?? undefined;
  if (![id, revision, requirement, version].every(s => s === undefined || /^[\w-]+$/.test(s))
      || (version && values.has('revision')) || [...values].some(([k]) =>
        !['spec', 'revision', 'requirement', 'version'].includes(k) || values.getAll(k).length > 1)) return null;
  return { id, revision, requirement, version };
}

function link(id: string, requirement?: string | null, revision = 'working', version?: string) {
  return '#spec=' + id + (version ? '&version=' + version : '&revision=' + revision)
    + (requirement ? '&requirement=' + requirement : '');
}

function useRead<T>(route: string | undefined, refresh = 0): { data?: T; error?: string } {
  const [result, set] = useState<{ route: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!route) return;
    let active = true;
    request<T>(route).then(data => { if (active) set({ route, data }); })
      .catch(e => { if (active) set({ route, error: e.message }); });
    return () => { active = false; };
  }, [route, refresh]);
  return result?.route === route ? result ?? {} : {};
}

function Contents({ rows, selected, narrow, toggle }: {
  rows: Row[]; selected?: string; narrow: boolean; toggle: (show: boolean) => void;
}) {
  const [query, search] = useState('');
  const [closed, collapse] = useState(new Set<string>());
  const parents = new Set(rows.map(r => r.parent));
  const hidden = new Set<string>();
  const q = query.trim().toLowerCase();
  const matches = (s: string) => s.toLowerCase().includes(q);
  const items = rows.flatMap(row => {
    const { id, number, title, parent } = row;
    const caption = <a key={id} href={link(id)} aria-current={selected === id ? 'page' : undefined}
      onClick={() => toggle(false)}><small>{number}</small><span>{title}</span></a>;
    if (q) {
      const links = matches(id) || matches(title) ? [caption] : [];
      for (const rule of row.requirements) if (matches(rule.text)) links.push(
        <a key={rule.id} href={link(id, rule.id)} className="spec-hit" onClick={() => toggle(false)}>
          <code>{rule.id}</code><span>{rule.title}</span>
        </a>);
      return links;
    }
    if (parent && (closed.has(parent) || hidden.has(parent))) { hidden.add(id); return []; }
    const expanded = !closed.has(id);
    return [<div key={id} data-depth={Math.min(4, number.split('.').length)}>
      {parents.has(id) ? <button aria-expanded={expanded} aria-label={text[expanded ? 'docs.collapse' : 'docs.expand'] + ' ' + title}
        onClick={() => {
          const next = new Set(closed);
          if (expanded) next.add(id); else next.delete(id);
          collapse(next);
        }}>{expanded ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}</button>
        : <FileText size={14}/>}
      {caption}
    </div>];
  });
  return <section className={'spec-index' + (narrow ? ' is-open' : '')} aria-label={text['docs.tree']}>
    <div className="search"><Search size={16}/>
      <input type="search" aria-label={text['docs.search']} placeholder={text['docs.hint']} value={query}
        onChange={event => search(event.target.value)}/>
    </div>
    <div className="spec-items">{items.length ? items : <p>{text['docs.noMatches']}</p>}</div>
  </section>;
}

function Reader({ doc, rows, position }: { doc: Document; rows: Row[]; position: Location }) {
  const [tab, select] = useState('read');
  const { requirement, revision, version } = position;
  const anchor = doc.requirement ?? requirement;
  const permalink = (id: string, rule?: string | null) => link(id, rule, revision, version);
  function resolve(href: string) {
    if (!href || /^(?:[a-z]+:|\/)/i.test(href)) return;
    let target: URL, file: string;
    try {
      target = new URL(href, 'https://local.invalid/' + doc.file.split('/').map(encodeURIComponent).join('/'));
      if (target.origin !== 'https://local.invalid') return;
      file = decodeURIComponent(target.pathname.slice(1));
    } catch { return; }
    const match = rows.find(row => row.file === file);
    if (!match) return;
    const fragment = target.hash.slice(1).toUpperCase();
    const rule = match.requirements.find(r => fragment === r.id || fragment.startsWith(r.id + '--'));
    return permalink(match.id, rule?.id);
  }
  return <section className="spec-reader" aria-label={text['docs.reader']}>
    <div className="spec-tools">
      <div className="spec-crumbs" aria-label={text['docs.trail']}>
        {doc.breadcrumb.map((entry, i) => <span key={entry.id}>
          {i > 0 && <ChevronRight size={13}/>}
          <a href={permalink(entry.id)}>{entry.title}</a>
        </span>)}
      </div>
      <CopyButton name={text['docs.copy']} value={location.origin + location.pathname + permalink(doc.id, anchor)}/>
    </div>
    <div className="spec-caption">
      <code>{doc.id}</code><span>r{doc.revision}</span><b>{doc.status}</b>
      <span>{version ?? doc.oid?.slice(0, 12) ?? text['docs.live']}</span>
      <span title={text['docs.language']}>{doc.locale}</span>
      {(doc.oid || version) && <a href={link(doc.id, anchor)}>{text['docs.current']}</a>}
    </div>
    <code className="spec-file">{doc.file}</code>
    <div className="spec-tabs">
      <button aria-pressed={tab === 'read'} onClick={() => select('read')}>{text['docs.read']}</button>
      <button aria-pressed={tab === 'raw'} onClick={() => select('raw')}>{text['docs.source']}</button>
    </div>
    <div className="spec-page" key={tab}>
      {tab === 'raw' ? <pre className="spec-source" tabIndex={0} role="region" aria-label={text['docs.raw']}>{doc.raw}</pre>
        : <>
          {anchor && !doc.requirements.some(r => r.id === anchor) && <p role="alert">{text['docs.missingAnchor']}</p>}
          <Markdown source={doc.body} anchor={anchor ?? null} resolve={resolve}/>
          {!!doc.children.length && <section className="spec-children">
            <h3>{text['docs.children']}</h3>
            {doc.children.map(child => <a key={child.id} href={permalink(child.id)}>
              <FileText size={15}/>{child.title}<ChevronRight size={14}/>
            </a>)}
          </section>}
        </>}
    </div>
  </section>;
}

export default function Specs({ refresh }: Props) {
  const [position, set] = useState(readLink);
  const [narrow, toggle] = useState(false);
  useEffect(() => {
    const open = () => { set(readLink()); toggle(false); };
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);
  const index = useRead<Index>('specs', refresh);
  const rows = index.data?.specs ?? [];
  const first = rows[0];
  const where: Location | undefined = position ?? (first && { id: first.id, revision: 'working' });
  const doc = useRead<Document>(where && 'specs/' + (where.requirement ?? where.id)
    + (where.version ? '?version=' + where.version : '?revision=' + where.revision), refresh);
  if (!index.data && !where) return index.error ? <p role="alert">{index.error}</p> : <p role="status">{text['docs.load']}</p>;
  if (index.data && !first && !where) return <p className="empty">{text['docs.empty']}</p>;
  return <div className="specs">
    <button className="subtle spec-browse" aria-expanded={narrow} onClick={() => toggle(!narrow)}>
      <BookOpen size={16}/>{text[narrow ? 'docs.hide' : 'docs.browse']}<ChevronDown size={16}/>
    </button>
    {index.error ? <p role="alert">{index.error}</p> : <Contents rows={rows} selected={doc.data?.id} narrow={narrow} toggle={toggle}/>}
    {position === null ? <p role="alert">{text['docs.invalidLink']}</p>
      : doc.error ? <p role="alert">{doc.error}</p> : !doc.data || !where ? <p role="status">{text['docs.load']}</p>
      : <Reader key={JSON.stringify(where)} doc={doc.data} rows={rows} position={where}/>}
  </div>;
}
