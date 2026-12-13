import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle2, GitBranch, GitCommitHorizontal, GitPullRequest, RefreshCw, TriangleAlert } from 'lucide-react';
import type { selectionView } from '../../packages/core/selection.js';
import { request } from './api.js';
import { CandidateDiff } from './integration.js';
import { format, text } from './language.js';
import { CopyButton, Dialog, label, shortId } from './shared.js';
import './selection.css';

type View = ReturnType<typeof selectionView>;
type Props = { id: string; offline: boolean; refresh: () => Promise<void> };
type Send = (body: { action: string; [key: string]: unknown }) => Promise<void>;

export function SelectionButton(props: Props) {
  const [open, setOpen] = useState(false);
  return <><button className="subtle" onClick={() => setOpen(true)}><GitPullRequest size={16}/>{text['trial.title']}</button>
    {open && createPortal(<SelectionDialog {...props} close={() => setOpen(false)}/>, document.body)}</>;
}

function Pick({ view, send, disabled }: { view: View; send: Send; disabled: boolean }) {
  const [mode, setMode] = useState<'hunks' | 'commits'>('hunks');
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => setChecked([]), [mode, view.revision]);
  const input = (id: string) => <input type="checkbox" checked={checked.includes(id)} disabled={disabled}
    onChange={event => setChecked(event.target.checked ? [...checked, id] : checked.filter(v => v !== id))}/>;
  if (!view.commits.length) return <p>{text['trial.noChanges']}</p>;
  return <>
    <p>{text['trial.prompt']}</p>
    <div className="pick-row">
      <div className="pick-modes">
        <button aria-pressed={mode === 'hunks'} onClick={() => setMode('hunks')}>{text['trial.hunks']}</button>
        <button aria-pressed={mode === 'commits'} onClick={() => setMode('commits')}>{text['trial.commits']}</button>
      </div>
      <span>{format('count.chosen', { count: checked.length })}</span>
    </div>
    <div className="pick-list">
      {mode === 'hunks' ? view.hunks.map(h => <section key={h.id}>
        <label>{input(h.id)}<span>{h.file} <code>{h.patch.split('\n')[0]}</code></span></label>
        <CandidateDiff patch={h.patch.slice(h.patch.indexOf('\n') + 1)} name={h.file}/>
      </section>) : view.commits.map(c => <label key={c.oid}>
        {input(c.oid)}<span><strong>{c.title}</strong><code>{c.oid}</code></span>
      </label>)}
    </div>
    <footer><button className="primary" disabled={disabled || !checked.length}
      onClick={() => send({ action: 'select', [mode]: checked })}>{text['trial.save']}<ArrowRight size={16}/></button></footer>
  </>;
}

function Checks({ view }: { view: View }) {
  const review = view.review!;
  const command = 'dotvibe ticket run ' + view.ticket;
  return <section className="trial-checks">
    <h3>{review.ready ? <><CheckCircle2 size={16}/>{text['trial.ready']}</> : text['trial.checks']}</h3>
    {review.check && <details>
      <summary>{!review.check.current && text['trial.earlier'] + ' · '}{review.check.verdict} · {review.check.test}</summary>
      <code>{review.check.candidate_revision}</code><code>{review.check.run}</code>
      {review.tests.map(test => <p key={test.test}>{test.test} · {test.run}</p>)}
    </details>}
    {review.blockers.map(code => <p key={code}>{label('trial', code)}</p>)}
    {!review.ready && <>
      <p className="hint">{text['trial.preview']}</p>
      <div className="pick-row"><code>{command}</code><CopyButton name={text['trial.copyCommand']} value={command}/></div>
    </>}
    <p>{text['trial.pending']}</p>
  </section>;
}

function Handoff({ view, send, disabled }: { view: View; send: Send; disabled: boolean }) {
  const [choice, setChoice] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const { handoff, preparation } = view;
  if (!handoff || !preparation) return <p>{text['trial.unknown']}</p>;
  return <section className="trial-handoff">
    <label>{text['trial.route']}
      <select value={choice} disabled={disabled} onChange={e => { setChoice(e.target.value); setConfirmed(false); }}>
        <option value="">{text['trial.choose']}</option>
        <option value={handoff.revision}>{handoff.revision}</option>
      </select>
    </label>
    {choice && <>
      <div><h3>{text['trial.repeat']}</h3><p>{handoff.stages.map(stage => label('stage', stage)).join(' → ')}</p></div>
      <div><h3>{text['trial.recheck']}</h3><p>{handoff.recheck.map(key => label('trial', key)).join(' · ')}</p></div>
      <label className="candidate-consent">
        <input type="checkbox" checked={confirmed} disabled={disabled} onChange={e => setConfirmed(e.target.checked)}/>
        <span>{text['trial.confirm']}<code>{preparation.candidate}</code></span>
      </label>
    </>}
    <footer><button className="primary" disabled={disabled || !confirmed || choice !== handoff.revision}
      onClick={() => send({ action: 'handoff', candidate: preparation.candidate, workflow: choice })}>
      {text['trial.resume']}<ArrowRight size={16}/>
    </button></footer>
  </section>;
}

function Selected({ view, send, disabled, offline }: { view: View; send: Send; disabled: boolean; offline: boolean }) {
  const { selection, preparation: p, remote } = view;
  if (!selection) return null;
  const blocked = disabled || (!!remote && offline);
  return <>
    <details className="trial-chosen" open={!p}>
      <summary>{text['trial.selected']}</summary>
      <CandidateDiff patch={selection.patch} name={text['trial.changes']}/>
    </details>
    {p && <section className="trial-result">
      <h3>{p.state === 'conflict' ? <><TriangleAlert size={16}/>{text['trial.conflict']}</> : text['trial.folder']}</h3>
      <div className="pick-row"><code>{p.path}</code><CopyButton name={text['board.copy']} value={p.path}/></div>
      <dl className="trial-refs">
        <div><dt>{text['trial.branch']}</dt><dd><code>{p.branch}</code></dd></div>
        {p.candidate && <div><dt>{text['trial.commit']}</dt><dd><code>{p.candidate}</code></dd></div>}
      </dl>
      {p.state === 'conflict' && <>
        <p>{text['trial.conflictHint']}</p>
        <ul>{p.conflicts.map(file => <li key={file}><code>{file}</code></li>)}</ul>
      </>}
      {p.state === 'stale' && <p role="alert">{text['trial.targetChanged']}</p>}
      {p.state === 'blocked' && <p role="alert">{text['trial.blocked']}</p>}
      {p.state === 'changed' && <p role="alert">{text['trial.changed']}</p>}
      {p.patch && <CandidateDiff patch={p.patch} name={text[p.state === 'resolved' ? 'trial.resolution' : 'integration.diff']}/>}
    </section>}
    {!p && <p>{text['trial.only']}</p>}
    {p?.state === 'prepared' && <><Checks view={view}/>
      <Handoff key={view.revision} view={view} send={send} disabled={blocked}/></>}
    <footer>
      <button className="subtle" disabled={disabled} onClick={() => send({ action: 'revise' })}>{text['trial.undo']}</button>
      {(!p || p.state === 'stale' || !!remote) && <button className="primary" disabled={blocked} onClick={() => send({ action: 'prepare' })}>
        {text[remote ? 'trial.prepareRemote' : 'trial.candidate']}<ArrowRight size={16}/></button>}
      {p?.state === 'resolved' && <button className="primary" disabled={blocked} onClick={() => send({ action: 'resolve' })}>
        {text['trial.resolve']}<ArrowRight size={16}/></button>}
    </footer>
  </>;
}

function SelectionDialog({ id, close, refresh, offline }: Props & { close: () => void }) {
  const route = 'tickets/' + id + '/selection';
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  async function load(body?: { action: string }) {
    setBusy(true);
    setError('');
    try {
      if (view && body) {
        await request(route, { body, revision: view.revision, id: crypto.randomUUID() }, 60000);
        await refresh();
        if (body.action === 'handoff') return close();
      }
      setView(await request<View>(route));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [id]);
  const disabled = busy || !!error;
  return <Dialog className="stage-actions candidate-dialog trial-dialog" heading="selection-heading" close={close}>
    <div className="eyebrow"><GitPullRequest size={16}/><code>{shortId(id)}</code></div>
    <div className="pick-row">
      <h2 id="selection-heading">{text['trial.title']}</h2>
      <button className="subtle" disabled={busy} onClick={() => load()}><RefreshCw size={15}/>{text['trial.refresh']}</button>
    </div>
    {error && <div role="alert"><p>{error}</p></div>}
    {!view && busy && <p role="status">{text['board.loading']}</p>}
    {view && <div className="candidate-panel" aria-busy={busy}>
      <dl className="candidate-refs">
        <div><dt><GitCommitHorizontal size={15}/>{text['trial.head']}</dt><dd><code>{view.head}</code></dd></div>
        <ArrowRight size={16}/>
        <div><dt><GitBranch size={15}/>{text['trial.target']} · {view.remote && view.remote + '/'}{view.target_branch}</dt>
          <dd><code>{view.target}</code></dd></div>
      </dl>
      {!view.target_verified && <p className="hint">{text[offline ? 'trial.remoteOffline' : 'trial.cached']}</p>}
      {(view.dirty || view.head !== view.current) && <p className="hint">{text['selection.excluded']}</p>}
      {view.selection ? <Selected view={view} send={load} disabled={disabled} offline={offline}/>
        : <Pick view={view} send={load} disabled={disabled}/>}
    </div>}
  </Dialog>;
}
