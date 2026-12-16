import { markerKey } from '../../packages/core/markers.js';
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, FileText, Search } from 'lucide-react';
import type { discovery } from '../../packages/core/discovery.js';
import { format, number, text } from './language.js';
import { useRead } from './use-read.js';

type Response = ReturnType<ReturnType<typeof discovery>['specs']>;
type Draft = NonNullable<Response['draft']>;
type Group = { marker?:string; spec?:string; name: string; path: string; rows: Draft['entries']; children: Map<string, Group> };
const pageSize = 30;

const label = (id: string) => markerKey(id) === id ? id : '[' + id + ']';

function tree(draft: Draft, search: string) {
  const root: Group = { name: text['docs.allDraft'], path: '', rows: [], children: new Map() };
  const query = search.trim().toLowerCase();
  const path = (id: string) => id.replace(/^REQ-\d+-/, '');
  const goals = new Map(draft.entries.map(row => [path(row.id), ('heading' in row && row.heading) || row.title]));
  for (const row of draft.entries) {
    const domainKey = path(row.id).split(':')[0]!;
    if (query && ![label(row.id),row.document,row.area,row.title,row.source,'heading' in row && row.heading,
        draft.domains?.[domainKey],draft.domains?.[domainKey.split('.')[0]!]].some(s=>s && s.toLowerCase().includes(query))) continue;
    root.rows.push(row);
    const [domain,goal] = path(row.id).split(':');
    const parent = goals.get(domain + ':' + goal?.split('.')[0]);
    const segments = draft.outline ? [...domain!.split('.'), parent ?? ''].filter(Boolean) : draft.functional ? [row.document, row.area].filter(Boolean)
      : row.source ? row.source.replace(/:\d+$/, '').split('/') : [text['docs.noCitation']];
    let group = root;
    for (const [index,name] of segments.entries()) {
      let child = group.children.get(name);
      if (!child) {
        const domain = segments.slice(0,index+1).join('.');
        const spec = draft.outline && index < domainKey.split('.').length ? draft.domains?.[domain] : undefined;
        const marker = spec ? spec + '-' + domain : group.marker;
        child = { name, spec, marker, path: group.path ? group.path + '/' + name : name, rows: [], children: new Map() };
        group.children.set(name, child);
      }
      group = child;
      group.rows.push(row);
    }
  }
  return root;
}

function DraftReader({ draft, setup }: { draft: Draft; setup: () => void }) {
  const [query, search] = useState('');
  const [narrow, toggle] = useState(false);
  const [expanded, expand] = useState(new Set<string>());
  const [selection, select] = useState<Group>();
  const [start, page] = useState(0);
  const root = useMemo(() => tree(draft, query), [draft, query]);
  const group = selection ?? root;
  const total = group.rows.length;
  const end = Math.min(start + pageSize, total);
  function branch(item: Group, depth = 0) {
    const open = expanded.has(item.path);
    const fold = () => {
      const next = new Set(expanded);
      if (open) next.delete(item.path); else next.add(item.path);
      expand(next);
    };
    return <div key={item.path}>
      <div className="draft-node" style={{ paddingLeft: Math.min(depth, 5) * 12 }}>
        {item.children.size && item !== root ? <button aria-expanded={open} onClick={fold}
          aria-label={text[open ? 'docs.collapse' : 'docs.expand'] + ' ' + item.name}>
          {open ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
        </button> : <FileText size={15}/>}
        <button aria-label={item.name} title={item.path || item.name} aria-pressed={group === item}
          onClick={() => { select(item); page(0); toggle(false); if (item.children.size && !open && item !== root) fold(); }}>
          <span>{item.spec && <code>{item.spec}</code>}{item.name}</span><small>{number(item.rows.length)}</small>
        </button>
      </div>
      {(item === root || open) && [...item.children.values()].sort((a, b) => a.name.localeCompare(b.name))
        .map(child => branch(child, item === root ? 0 : depth + 1))}
    </div>;
  }
  return <div className="specs draft-specs">
    <button className="subtle spec-browse" aria-expanded={narrow} onClick={() => toggle(!narrow)}>
      <BookOpen size={16}/>{text[narrow ? 'docs.hide' : 'docs.browse']}<ChevronDown size={16}/>
    </button>
    <section className={'spec-index' + (narrow ? ' is-open' : '')} aria-label={text['docs.tree']}>
      <div className="search"><Search size={16}/>
        <input type="search" aria-label={text['docs.draftSearch']} placeholder={text['docs.draftSearch']} value={query}
          onChange={event => { search(event.target.value); select(undefined); page(0); }}/>
      </div>
      <small>{text[draft.functional ? 'docs.byArea' : 'docs.bySource']}</small>
      <div className="draft-tree">{branch(root)}</div>
    </section>
    <section className="spec-reader" aria-label={text['docs.draft']}>
      <div className="spec-caption">
        <b>{text['docs.draft']}</b><code>{label(group.marker ?? draft.id)}</code><code>{draft.branch}</code><code title={draft.head}>{text['reviewDocs.source']} · {draft.head.slice(0, 12)}</code>
        {draft.candidate && <code title={draft.candidate}>{text['reviewDocs.candidate']} · {draft.candidate.slice(0,12)}</code>}
      </div>
      <div className="draft-intro">
        <p>{text[draft.functional ? 'docs.functionalHint' : 'docs.observedHint']}</p>
        <button className="subtle" onClick={setup}>{text['audit.initialization']}<ChevronRight size={15}/></button>
      </div>
      <div className="draft-pager">
        <strong>{group.path || text[draft.functional ? 'audit.requirements' : 'audit.measures']}</strong>
        {!!total && <span role="status">{format('docs.draftRange', { first: start + 1, last: end, total })}</span>}
        {total > pageSize && <>
          <button disabled={!start} onClick={() => page(start - pageSize)}>{text['docs.previous']}</button>
          <button disabled={end === total} onClick={() => page(end)}>{text['docs.next']}</button>
        </>}
      </div>
      <div className="spec-page" key={JSON.stringify([group.path, start, query])}>
        {!total && <p>{text[query ? 'docs.noMatches' : 'docs.noDraftRules']}</p>}
        {group.rows.slice(start, end).map(row => <article key={row.id}>
          <div className="spec-caption"><code>{label(row.id)}</code>{row.document && !draft.outline && <b>{row.document}</b>}{row.area && <span>{row.area}</span>}
            {row.unlocated && <b>{text['docs.checkSource']}</b>}</div>
          {'heading' in row && row.heading && <h3>{row.heading}</h3>}
          <p>{row.title}</p>
          {row.source && <code className="spec-file">{row.source}</code>}
        </article>)}
      </div>
    </section>
  </div>;
}

export function AuditSpecs({ refresh, setup }: { refresh: number | string; setup: () => void }) {
  const [retry, tick] = useState(0);
  const { data, error } = useRead<Response>('discovery/specs', refresh + ':' + retry);
  useEffect(() => {
    if (data?.state !== 'running' || error) return;
    const timer = setTimeout(() => tick(n => n + 1), 2000);
    return () => clearTimeout(timer);
  }, [data, error]);
  if (data?.draft && !error) return <DraftReader draft={data.draft} key={data.draft.id + refresh} setup={setup}/>;
  if (!data && !error) return <p role="status">{text['docs.load']}</p>;
  return <div className="empty">
    <p role={error ? 'alert' : 'status'}>{error || text[data?.state === 'paused' ? 'audit.paused' : 'docs.pendingDraft']}</p>
    <button className="subtle" onClick={setup}>{text['audit.initialization']}</button>
  </div>;
}
