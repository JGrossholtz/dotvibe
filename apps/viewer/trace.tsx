import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, GitCommitHorizontal, Link2, Search } from 'lucide-react';
import type { trace } from '../../packages/core/trace.js';
import { CommitRow } from './ticket-panes.js';
import { useRead } from './use-read.js';
import { CoverageButton } from './coverage.js';
import { request } from './api.js';
import { text, instant, number } from './language.js';
import { CopyButton, Dialog } from './shared.js';
import './trace.css';

type Result = ReturnType<typeof trace>;
type Commit = Extract<Result, { kind: 'commit' }>;
type Links = Extract<Result, { kind: 'links' }>;
type Open = (route: string) => void;

const kind = (value: string) => text[value === 'ticket' ? 'trace.ticket' : value === 'spec' ? 'trace.spec' : 'trace.requirement'];
const provenance = (value: string) => text[value === 'git_trailers' ? 'trace.git' :
  value === 'manual_confirmation' ? 'trace.manual' : 'trace.suggested'];

function Change({ result, open }: { result: Commit; open: Open }) {
  const { commit, files, patch } = result;
  function rows(links: typeof commit.links, suggestion = false) {
    return links.map(link => <button type="button" className="trace-record" key={link.id}
      data-reference={suggestion ? undefined : link.id} data-suggested={suggestion ? link.id : undefined}
      onClick={() => open('links/' + link.id)}>
      <span><small>{kind(link.kind)} · {link.provenance.map(provenance).join(' · ')}</small>
        <code>{link.id}</code>{link.missing ? text['trace.missing'] : link.title}</span><ChevronRight size={16}/>
    </button>);
  }
  return <>
    <div className="trace-summary">
      <h3>{commit.summary}</h3>
      <span>{commit.author} · {instant(commit.date, 'UTC')} · {commit.pull_request ? '#' + commit.pull_request : text['trace.noPR']}</span>
      <div><strong>{commit.repository}</strong><code>{commit.oid}</code>
        <CopyButton name={text['trace.copy']} value={commit.oid}/></div>
    </div>
    <div className="trace-body">
      <section>
        <h3>{text['trace.confirmed']} <span>{number(commit.links.length)}</span></h3>
        {rows(commit.links)}
        {commit.confirmation && <p>{commit.confirmation.author} · {commit.confirmation.reason}</p>}
        {!!commit.suggestions.length && <><h3>{text['trace.suggestions']}</h3>{rows(commit.suggestions, true)}</>}
      </section>
      <section>
        <h3>{text['trace.changes']} <span>{number(files.length)}</span></h3>
        {files.length ? files.map(file => <code className="trace-file" key={file}>{file}</code>) : <p>{text['trace.noChanges']}</p>}
        {patch === null ? <p>{text['trace.patchUnavailable']}</p> : !!patch &&
          <details><summary>{text['trace.diff']}</summary><pre tabIndex={0}>{patch}</pre></details>}
      </section>
    </div>
  </>;
}

function References({ result, open, subtree }: { result: Links; open: Open; subtree: boolean }) {
  const { record, commits, suggestions } = result;
  const loading = subtree !== result.subtree;
  function rows(list: typeof commits) {
    return list.map(item => <button className="trace-record" key={item.repository + item.oid}
      data-commit={item.oid} onClick={() => open('commits/' + item.repository + '/' + item.oid)}>
      <GitCommitHorizontal size={20}/><span><strong>{item.summary}</strong>
        <small>{item.repository} · {item.oid.slice(0, 12)} · {item.author} · {instant(item.date, 'UTC')}</small>
        {item.provenance.map(link => <small key={link.id}>{link.id} · {link.provenance.map(provenance).join(' · ')}</small>)}
      </span><ChevronRight size={16}/>
    </button>);
  }
  return <>
    <div className="trace-summary">
      <span>{kind(record.kind)} · {record.id}</span>
      <h3>{record.missing ? text['trace.missing'] : record.title}</h3>
      {record.kind === 'requirement' && !record.missing && <CoverageButton requirement={record.id}/>}
      {record.parent && <button className="subtle" onClick={() => open('links/' + record.parent)}>
        {text['trace.parent']} · {record.parent}</button>}
    </div>
    <section>
      {record.kind !== 'requirement' && <label className="trace-scope">
        <input type="checkbox" checked={subtree} disabled={loading}
          onChange={e => open('links/' + record.id + (e.target.checked ? '?scope=subtree' : ''))}/>
        {text['trace.subtree']}</label>}
      {loading ? <p role="status">{text['trace.reading']}</p>
        : commits.length ? rows(commits) : <p>{text['trace.noLinks']}</p>}
      {!loading && !!suggestions.length && <><h3>{text['trace.suggestions']}</h3>{rows(suggestions)}</>}
    </section>
  </>;
}

function Explorer({ id, commit, close }: { id?: string; commit?: string; close: () => void }) {
  const [trail, setTrail] = useState([commit ?? (id ? 'links/' + id : 'trace')]);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const open = (route: string) => setTrail(previous =>
    previous.at(-1) === route ? [...previous] : [...previous, route]);
  useEffect(() => {
    let current = true;
    setError('');
    const route = trail.at(-1)!;
    setResult(previous => previous?.kind === 'links' && route.split('?')[0] === 'links/' + previous.record.id
      ? previous : undefined);
    title.current?.closest('dialog')?.scrollTo(0, 0);
    request<Result>(route).then(value => {
      if (!current) return;
      setResult(value);
      if (input.current) input.current.value = value.kind === 'links' ? value.record.id : '';
    }).catch(e => { if (current) { setResult(undefined); setError(e.message); } });
    return () => { current = false; };
  }, [trail]);
  return <Dialog close={close} className="trace" heading="trace-heading">
    <h2 id="trace-heading" ref={title}><Link2 size={20}/>{text['trace.links']}</h2>
    <form onSubmit={e => {
      e.preventDefault();
      const value = input.current!.value.trim();
      if (value) open('links/' + encodeURIComponent(value));
    }}>
      {trail.length > 1 && <button type="button" className="subtle" onClick={() => setTrail(path => path.slice(0, -1))}>
        <ArrowLeft size={15}/>{text['trace.back']}</button>}
      <input ref={input} data-focus required aria-label={text['trace.search']} placeholder={text['trace.search']}/>
      <button className="primary"><Search size={16}/>{text['trace.find']}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {!result && !error && <p role="status">{text['trace.reading']}</p>}
    {result && <>
      {result.repositories.map(r => (r.stale || r.shallow) && <p key={r.repository} role="alert">
        {r.repository} · {r.stale && text['trace.stale']} {r.shallow && text['trace.shallow']}</p>)}
      {!!result.warnings.length && <details className="trace-warning">
        <summary>{text['trace.warnings']} ({number(result.warnings.length)})</summary>
        {result.warnings.map((w, i) => <p key={i}>
          {text[w.code === 'outsideHistory' ? 'trace.outside' : 'trace.wrongKind']} · {w.repository} · {w.oid} {w.id}
        </p>)}
      </details>}
      {result.kind === 'index' ? <>
        <p>{text['trace.hint']}</p>
        <dl className="attributes">
          <div><dt>{text['trace.records']}</dt><dd>{number(result.records)}</dd></div>
          <div><dt>{text['trace.links']}</dt><dd>{number(result.links)}</dd></div>
        </dl>
      </> : result.kind === 'links' ? <References result={result} open={open} subtree={trail.at(-1)!.endsWith('?scope=subtree')}/> : <Change result={result} open={open}/>}
      <details className="trace-heads" open={result.kind === 'index'}>
        <summary>{text['trace.heads']}</summary>
        {result.repositories.map(r => <p key={r.repository}>
          {r.repository} · {instant(r.read_at, 'UTC')}<code>{r.head ?? text['trace.empty']}</code>
        </p>)}
      </details>
    </>}
  </Dialog>;
}

// History indexing is deliberately on demand, even in a project with thousands of commits.
export function TicketCommits({ ticket, revision }: { ticket: string; revision: string }) {
  const [visible, show] = useState(false);
  const [commit, inspect] = useState('');
  const { data, error, loading } = useRead<Links>(visible ? 'links/' + ticket : undefined, revision);
  return <>
    <button className="subtle" type="button" aria-expanded={visible} onClick={() => show(!visible)}>
      <GitCommitHorizontal size={15}/>{text[visible ? 'ticket.hideCommits' : 'ticket.showCommits']}
    </button>
    {visible && (error ? <p role="alert">{error}</p> : loading ? <p role="status">{text['trace.reading']}</p> :
      data?.commits.length ? data.commits.map(c => <CommitRow key={c.repository + c.oid}
        hash={c.oid} title={c.summary} open={() => inspect('commits/' + c.repository + '/' + c.oid)}/>) :
      <p className="hint">{text['trace.noLinks']}</p>)}
    {commit && createPortal(<Explorer commit={commit} close={() => inspect('')}/>, document.body)}
  </>;
}

export function TraceButton({ id }: { id?: string }) {
  const [opened, setOpened] = useState(false);
  return <>
    <button className="subtle" type="button" onClick={() => setOpened(true)}><Link2 size={16}/>{text['trace.links']}</button>
    {opened && createPortal(<Explorer id={id} close={() => setOpened(false)}/>, document.body)}
  </>;
}
