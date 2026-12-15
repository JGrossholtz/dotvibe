import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, FileText, Search } from 'lucide-react';
import { parseSpecLink, specLink as link, type SpecLocation as Location } from '../../packages/core/spec-link.js';
import type { currentSpecs } from '../../packages/core/spec-tree.js';
import type { specHistory } from '../../packages/core/spec-history.js';
import type { PrintDecision } from '../../packages/core/print/worker.js';
import type { specRecords } from '../../packages/core/spec-views.js';
import type { Definition } from '../../packages/core/test-catalog.js';
import { CoverageButton, Procedure } from './coverage.js';
import { TraceButton } from './trace.js';
import { AuditSpecs } from './audit-specs.js';
import { useRead } from './use-read.js';
import { RecordLinks } from './record-links.js';
import { format, instant, text } from './language.js';
import { CandidateDiff } from './integration.js';
import { Markdown } from './markdown.js';
import { CopyButton, shortId } from './shared.js';
import './specs.css';

type Index = ReturnType<ReturnType<typeof currentSpecs>['list']>;
type Row = Index['specs'][number];
type Document = ReturnType<ReturnType<typeof specHistory>['show']>;
type Props = { refresh: number | string; open: (id: string) => void };

function readLink() {
  return location.hash.startsWith('#spec=') ? parseSpecLink(location.hash) : undefined;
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
      const links = matches(id) || matches(title) || (row.marker && matches('[' + row.marker + ']')) ? [caption] : [];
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

type Archive = ReturnType<typeof specHistory>;
type Timeline = ReturnType<Archive['history']> & { print_decisions?: Record<string, PrintDecision> };
type Diff = ReturnType<Archive['compare']>;

function History({ doc, open, refresh }: Props & { doc: Document }) {
  const route = 'specs/' + (doc.requirement ?? doc.id);
  const { data, error } = useRead<Timeline>(route + '/history', refresh);
  const [start, setFrom] = useState('');
  const [end, setTo] = useState('');
  const entries = data?.entries ?? [];
  const from = start || entries[1]?.oid || 'working';
  const to = end || entries[0]?.oid || 'working';
  const compare = entries.length > 1 && from !== to;
  const diff = useRead<Diff>(compare ? route + '/compare?from=' + from + '&to=' + to : undefined);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">{text['docs.load']}</p>;
  function side(key: string, value: string, set: (id: string) => void) {
    const row = entries.find(e => (e.oid ?? 'working') === value);
    const decision = row?.oid && data?.print_decisions?.[row.oid];
    const description = data?.print_decisions ? text[decision ? 'lab.localDecision' : 'lab.unverifiedDecision']
      : row?.approval ? text['docs.approval'] + ' ' + row.approval : text['docs.noApproval'];
    return row && <section>
      <label>{key}
        <select aria-label={key} value={value} onChange={event => set(event.target.value)}>
          {entries.map(e => <option key={e.oid ?? 'working'} value={e.oid ?? 'working'}>
            r{e.revision} · {e.oid?.slice(0, 12) ?? text['docs.live']}
          </option>)}
        </select>
      </label>
      <a href={link(row.id, row.requirement, value)}>{text['docs.open']} {row.revision}</a>
      {row.author && row.date && <p>{row.author} · {instant(row.date, 'UTC')}</p>}
      <code>{row.file}</code>
      <p>{row.breadcrumb.map(entry => entry.title).join(' → ')}</p>
      <small>{row.status} · {description}</small>
      {decision && <div className="print-decision">
        <small>{decision.actor} · <time dateTime={decision.at}>{instant(decision.at, 'UTC')}</time></small>
        <button type="button" className="subtle" aria-label={format('lab.openDecision', { id: decision.ticket })}
          onClick={() => open(decision.ticket)}>{format('lab.openDecision', { id: shortId(decision.ticket) })}</button>
      </div>}
    </section>;
  }
  return <section className="spec-comparison">
    {data.storage === 'external-local' && <p>{text['docs.historyLocal']}</p>}
    {data.shallow && <p>{text['docs.shallow']}</p>}
    <div className="spec-pair">
      {entries.length > 1 && side(text['docs.from'], from, setFrom)}
      {side(text['docs.to'], to, setTo)}
    </div>
    {!compare ? <p>{entries.length > 1 ? text['docs.same'] : text['docs.one']}</p>
      : diff.error ? <p role="alert">{diff.error}</p> : !diff.data ? <p role="status">{text['docs.load']}</p>
      : <>
        <div className="spec-changes">
          {diff.data.requirements.map(rule => <span key={rule.id}>
            {rule.id} · {text[rule.change === 'added' ? 'docs.added' : rule.change === 'removed' ? 'docs.removed' : 'docs.changed']}
          </span>)}
        </div>
        {diff.data.patch ? <CandidateDiff patch={diff.data.patch} name={text['docs.diff']}/> : <p>{text['docs.noChange']}</p>}
      </>}
  </section>;
}

function Related({ doc, open, refresh }: Props & { doc: Document }) {
  const id = doc.requirement ?? doc.id;
  const [subtree, include] = useState(false);
  const [selected, select] = useState('');
  const { data, error } = useRead<ReturnType<typeof specRecords>>(
    'specs/' + id + '/related' + (subtree ? '?scope=subtree' : ''), refresh);
  const test = useRead<Definition>(selected ? 'tests/' + selected : undefined, refresh);
  return <section className="spec-related">
    <strong>{text['docs.currentRecords']} · {id}</strong>
    <div className="spec-actions">
      {!doc.requirement && <label>
        <input type="checkbox" checked={subtree} onChange={event => {
          include(event.target.checked);
          select('');
        }}/>{text['trace.subtree']}
      </label>}
      <RecordLinks id={id}/>
      <TraceButton id={id}/>
      {doc.requirement && <CoverageButton requirement={doc.requirement}/>}
    </div>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">{text['docs.load']}</p> : <>
      {!data.tickets.length && !data.tests.length && <p>{text['docs.none']}</p>}
      {!!data.tickets.length && <h3>{text['docs.tickets']}</h3>}
      {data.tickets.map(row => <button key={row.id} className="spec-record" onClick={() => open(row.id)}>
        <span><code>{row.id}</code>{row.title}</span><small>{row.references.join(', ')}</small>
      </button>)}
      {!!data.tests.length && <h3>{text['docs.tests']}</h3>}
      {data.tests.map(row => <div key={row.id}>
        <button className="spec-record" aria-expanded={selected === row.id}
          onClick={() => select(selected === row.id ? '' : row.id)}>
          <span><code>{row.id}</code>{row.title}</span><small>{row.references.join(', ')}</small>
          {selected === row.id ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
        </button>
        {selected === row.id && (test.error ? <p role="alert">{test.error}</p>
          : test.data ? <Procedure item={test.data}/> : <p role="status">{text['docs.load']}</p>)}
      </div>)}
    </>}
  </section>;
}

function Reader({ doc, position, ...props }: Props & { doc: Document; position: Location }) {
  const [tab, select] = useState('read');
  const { requirement, version } = position;
  const anchor = doc.requirement ?? requirement;
  const permalink = (id: string, rule?: string | null) => link(id, rule, doc.oid ?? 'working', version);
  function resolve(href: string) {
    if (!href || /^(?:[a-z]+:|\/)/i.test(href)) return;
    let target: URL, file: string;
    try {
      target = new URL(href, 'https://local.invalid/' + doc.file.split('/').map(encodeURIComponent).join('/'));
      if (target.origin !== 'https://local.invalid') return;
      file = decodeURIComponent(target.pathname.slice(1));
    } catch { return; }
    const match = doc.links.find(row => row.file === file);
    if (!match) return;
    const fragment = target.hash.slice(1).toUpperCase();
    const rule = match.requirements.find(r => fragment === r || fragment.startsWith(r + '--'));
    return permalink(match.id, rule);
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
      <button aria-pressed={tab === 'history'} onClick={() => select('history')}>{text['docs.history']}</button>
      <button aria-pressed={tab === 'related'} onClick={() => select('related')}>{text['docs.related']}</button>
    </div>
    <div className="spec-page" key={tab}>
      {tab === 'history' ? <History doc={doc} key={doc.sha256} {...props}/>
        : tab === 'related' ? <Related doc={doc} {...props}/>
        : tab === 'raw' ? <pre className="spec-source" tabIndex={0} role="region" aria-label={text['docs.raw']}>{doc.raw}</pre>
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

export default function Specs({ refresh, open, liveRevision, setup }: Props & { liveRevision?: string; setup?: () => void }) {
  // A local ticket update can change the working document or the set of linked records.
  const snapshot = liveRevision ? refresh + ':' + liveRevision : refresh;
  const [position, set] = useState(readLink);
  const [draft, showDraft] = useState(false);
  const [narrow, toggle] = useState(false);
  useEffect(() => {
    const open = () => { set(readLink()); showDraft(false); toggle(false); };
    window.addEventListener('hashchange', open);
    // Navigation can precede this effect while the lazy reader is mounting.
    open();
    return () => window.removeEventListener('hashchange', open);
  }, []);
  const index = useRead<Index>('specs', snapshot);
  const rows = index.data?.specs ?? [];
  const first = rows[0];
  const where: Location | undefined = position ?? (first && { id: first.id, revision: 'working' });
  const doc = useRead<Document>(where && 'specs/' + (where.requirement ?? where.id)
    + (where.version ? '?version=' + where.version : '?revision=' + where.revision), snapshot);
  if (!index.data && !where) return index.error ? <p role="alert">{index.error}</p> : <p role="status">{text['docs.load']}</p>;
  if (index.data && !first && !where && position !== null) return setup
    ? <AuditSpecs refresh={refresh} setup={setup}/> : <p className="empty">{text['docs.empty']}</p>;
  return <>
    {setup && <div className="spec-tabs">
      <button aria-pressed={!draft} onClick={() => showDraft(false)}>{text['docs.project']}</button>
      <button aria-pressed={draft} onClick={() => showDraft(true)}>{text['docs.draft']}</button>
    </div>}
    {setup && draft ? <AuditSpecs refresh={refresh} setup={setup}/> : <div className="specs">
      <button className="subtle spec-browse" aria-expanded={narrow} onClick={() => toggle(!narrow)}>
        <BookOpen size={16}/>{text[narrow ? 'docs.hide' : 'docs.browse']}<ChevronDown size={16}/>
      </button>
      {index.error ? <p role="alert">{index.error}</p> : <Contents rows={rows} selected={doc.data?.id} narrow={narrow} toggle={toggle}/>}
      {position === null ? <p role="alert">{text['docs.invalidLink']}</p>
        : doc.error ? <p role="alert">{doc.error}</p> : !doc.data || !where ? <p role="status">{text['docs.load']}</p>
        : <Reader key={JSON.stringify([where, liveRevision ? doc.data.id : doc.data.sha256])}
            doc={doc.data} position={where} refresh={snapshot} open={open}/>}
    </div>}
  </>;
}
