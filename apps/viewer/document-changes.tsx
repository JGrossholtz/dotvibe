import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDiff, FilePenLine, RefreshCw } from 'lucide-react';
import type { changes } from '../../packages/core/doc-changes.js';
import type { ChangePreview } from '../../packages/core/doc-preview.js';
import type { currentSpecs } from '../../packages/core/spec-tree.js';
import type { findings } from '../../packages/core/findings.js';
import { FindingPicker, Observed, startingChoices } from './findings.js';
import { request } from './api.js';
import { instant, text } from './language.js';
import { CandidateDiff } from './integration.js';
import { LinkSource } from './record-links.js';
import { Dialog, label } from './shared.js';
import { useRead } from './use-read.js';
import './document-changes.css';

type History = ReturnType<typeof changes>;
type Saved = History['proposals'][number];
type Specs = ReturnType<typeof currentSpecs>;
type Write = { route: string; done: (id: string) => void };

function Compare({ plan, close }: { plan: ChangePreview; close?: () => void }) {
  const [mode, show] = useState<'diff' | 'base' | 'draft'>('diff');
  const choices = { diff: text['change.diff'], base: text['change.base'], draft: text['change.draft'] };
  return <>
    {plan.prototype && <>
      <Observed source={plan.prototype} close={close}/>
      <strong>{text['finding.becomes']}</strong>
    </>}
    <div className="change-id">
      <strong>{plan.spec}</strong>
      {plan.prototype?.child ? <span>{text['finding.new']}</span>
        : <code title={plan.base.sha256}>r{plan.base.revision} · {plan.base.sha256.slice(0, 10)}</code>}
      <span>→</span>
      <code title={plan.draft.sha256}>r{plan.draft.revision} · {plan.draft.sha256.slice(0, 10)}</code>
    </div>
    <p className="change-summary">{plan.impact}</p>
    <div className="change-rules">{plan.requirements.map(rule =>
      <span key={rule.id} className={rule.change}>{rule.id} · {text[rule.change === 'added' ? 'docs.added' :
        rule.change === 'removed' ? 'docs.removed' : 'docs.changed']}</span>)}</div>
    <div className="change-modes">
      {(['diff', 'base', 'draft'] as const).filter(key => key !== 'base' || !plan.prototype?.child).map(key =>
        <button key={key} aria-pressed={mode === key} onClick={() => show(key)}>{choices[key]}</button>)}
    </div>
    {mode === 'diff' ? <CandidateDiff patch={plan.patch} name={text['docs.diff']}/>
      : <pre className="candidate-diff" role="region" aria-label={choices[mode]} tabIndex={0}>{plan[mode].raw}</pre>}
    {!!plan.links.length && <details>
      <summary>{text['change.links']}</summary>
      {plan.links.map((link, i) => <LinkSource key={i} link={link}/>)}
    </details>}
  </>;
}

function Editor({ route, done, cancel, prior, trial }: Write & { cancel: () => void; prior?: Saved; trial?: string }) {
  const [epoch, refresh] = useState(0);
  const available = useRead<ReturnType<typeof findings>>(trial ? 'tickets/' + trial + '/findings' : undefined, epoch);
  const [choices, choose] = useState(() => startingChoices(prior?.prototype));
  const child = trial ? choices.child : undefined;
  const index = useRead<ReturnType<Specs['list']>>('specs');
  const [spec, select] = useState(prior?.prototype?.parent?.id ?? prior?.spec ?? '');
  const doc = useRead<ReturnType<Specs['show']>>(spec ? 'specs/' + spec : undefined);
  const [body, edit] = useState(prior?.draft.raw.replace(/^---\n[\s\S]*?\n---\n/, ''));
  const [impact, explain] = useState(prior?.impact ?? '');
  const [plan, preview] = useState<ChangePreview>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const attempt = useRef('');
  const [latest, update] = useState<ReturnType<Specs['show']>>();
  const source = latest ?? doc.data;
  const initial = child ? '' : source?.body;
  const draft = body ?? initial;
  const modified = body !== undefined && body !== initial;
  const label = child ? text['finding.parent'] : text['change.spec'];
  const unavailable = choices.observations.some(id => !available.data?.observations.some(o => o.id === id))
    || choices.artifacts.some(id => !available.data?.artifacts.some(a => a.id === id));
  const missing = trial && (unavailable || !choices.observations.length || (child && (!child.id.trim() || !child.title.trim())));
  async function reload() {
    wait(true);
    try {
      update(await request<ReturnType<Specs['show']>>('specs/' + spec));
      preview(undefined);
      refresh(n => n + 1);
      fail('');
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  async function submit() {
    if (!source || busy) return;
    wait(true);
    fail('');
    const input = { action: 'submit', spec, text: draft, impact, ...(trial && { prototype: choices }) };
    try {
      if (!plan) {
        attempt.current = crypto.randomUUID();
        preview(await request<ChangePreview>(route + '/preview',
          { body: input, revision: source.sha256, id: crypto.randomUUID() }));
      } else {
        const receipt = await request<{ id: string }>(route, { body: input, revision: plan.revision, id: attempt.current });
        done(receipt.id);
      }
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  const problem = index.error || doc.error || available.error || error;
  return <>
    {plan ? <Compare plan={plan}/> : <>
      {trial && available.data && <>
        <FindingPicker available={available.data} value={choices} set={choose} locked={modified} busy={busy}/>
        {unavailable && <div role="alert">
          <p>{text['error.invalidFinding']}</p>
          <button className="subtle" disabled={busy} onClick={() => choose({ ...choices, observations: [], artifacts: [] })}>
            {text['finding.clear']}
          </button>
        </div>}
      </>}
      <label>{label}
        <select aria-label={label} value={spec} disabled={busy || modified}
          onChange={e => { select(e.target.value); edit(undefined); update(undefined); fail(''); }}>
          <option value="">{text['change.select']}</option>
          {index.data?.specs.map(row => <option key={row.id} value={row.id}>{row.number} · {row.title} · {row.id}</option>)}
        </select>
      </label>
      {source && <>
        <label>{text['change.body']}
          <textarea aria-label={text['change.body']} className="doc-editor" rows={12} value={draft} disabled={busy} onChange={e => edit(e.target.value)}/>
        </label>
        <p className="hint">{text[trial ? 'finding.help' : 'change.help']}</p>
        <label>{text['change.impact']}<textarea aria-label={text['change.impact']} rows={2} maxLength={4000} value={impact}
          disabled={busy} placeholder={text['change.explain']} onChange={e => explain(e.target.value)}/></label>
      </>}
    </>}
    {problem && <p role="alert">{problem}</p>}
    {error && <button className="subtle" disabled={busy} onClick={reload}>{text['change.reload']}</button>}
    <footer>
      <button className="subtle" disabled={busy}
        onClick={() => plan ? preview(undefined) : cancel()}>{plan ? text['change.edit'] : text['board.cancel']}</button>
      <button className="primary" disabled={busy || !source || !!missing || !draft?.trim() || !impact.trim() || draft === initial}
        onClick={submit}>{plan ? text['change.submit'] : text['change.previewDiff']}</button>
    </footer>
  </>;
}

function Review({ item, route, done, close }: Write & { item: Saved; close: () => void }) {
  const [reason, explain] = useState('');
  const [confirmed, confirm] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const attempt = useRef({ key: '', id: '' });
  async function decide(action: 'approve' | 'reject') {
    if (busy) return;
    wait(true);
    fail('');
    const body = { action, proposal: item.id, reason };
    const key = JSON.stringify(body);
    if (attempt.current.key !== key) attempt.current = { key, id: crypto.randomUUID() };
    try {
      await request(route, { body, revision: item.review_revision, id: attempt.current.id });
    } catch (e) { fail((e as Error).message); }
    finally { confirm(false); wait(false); done(item.id); }
  }
  const decision = item.decision;
  return <>
    <div className="change-id">
      <strong className={'change-state ' + item.state}>{label('change', item.state)}</strong>
      <span>{item.actor} · {instant(item.at, 'UTC')}</span>
    </div>
    {item.state === 'stale' && <p role="alert">{text['error.staleChange']}</p>}
    {item.state === 'unverified' && <p role="alert">{text['change.import']}</p>}
    {item.conflicts.length > 0 && <div role="alert">
      <strong>{text['change.conflicts']}</strong>
      {item.conflicts.map(c => <p key={c.ticket + c.proposal}>{c.ticket} · {c.proposal} · {[c.spec, ...c.requirements].filter(Boolean).join(', ')}</p>)}
    </div>}
    {item.prototype && <code>{item.id}</code>}
    <Compare plan={item} close={close}/>
    {decision && <div className="change-decision">
      <strong>{decision.actor} · {instant(decision.at, 'UTC')} · {text[decision.action === 'approve' ? 'change.approved' : 'change.rejected']}</strong>
      <p>{decision.reason}</p>
    </div>}
    {!decision && ['pending', 'conflict'].includes(item.state) && <>
      <label>{text['change.reason']}<textarea aria-label={text['change.reason']} rows={2} maxLength={4000} value={reason} disabled={busy}
        onChange={e => explain(e.target.value)}/></label>
      {item.state === 'pending' && <label className="candidate-consent">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={e => confirm(e.target.checked)}/>
        {text['change.confirm']}
      </label>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button className="danger" disabled={busy || !reason.trim()} onClick={() => decide('reject')}>{text['change.reject']}</button>
        {item.state === 'pending' && <button className="primary" disabled={busy || !reason.trim() || !confirmed}
          onClick={() => decide('approve')}>{text['change.approve']}</button>}
      </footer>
    </>}
  </>;
}

function Changes({ ticket, close, trial }: { ticket: string; close: () => void; trial: boolean }) {
  const [refresh, reload] = useState(0);
  const [selected, select] = useState('');
  const [editing, edit] = useState<'new' | Saved>();
  const route = 'tickets/' + ticket + '/changes';
  const { data, error } = useRead<History>(route, refresh);
  const rows = data?.proposals;
  const item = selected ? rows?.find(row => row.id === selected) : rows?.[0];
  const firstTrial = trial && rows?.length === 0 && !selected;
  function done(id: string) { edit(undefined); select(id); reload(n => n + 1); }
  return <Dialog heading="changes-heading" className="doc-changes" close={close}>
    <h2 id="changes-heading">{text['change.title']}</h2>
    <p className="hint">{ticket} · {text['change.delivery']}</p>
    {editing || firstTrial ? <Editor route={route} done={done} prior={editing === 'new' ? undefined : editing}
      trial={trial ? ticket : undefined} cancel={() => firstTrial ? close() : edit(undefined)}/> : <>
      <div className="change-tools">
        <button className="subtle" onClick={() => edit('new')}><FilePenLine size={15}/>{text[trial ? 'finding.propose' : 'change.new']}</button>
        {item?.state === 'stale' && (!item.prototype || trial) &&
          <button className="subtle" onClick={() => edit(item)}>{text['change.recompare']}</button>}
        {trial && item?.prototype && item.state === 'rejected' &&
          <button className="subtle" onClick={() => edit(item)}>{text['finding.revise']}</button>}
        <button onClick={() => reload(n => n + 1)}><RefreshCw size={15}/>{text['change.repeat']}</button>
      </div>
      {rows && rows.length > 1 && <label>{text['change.history']}
        <select aria-label={text['change.history']} value={item?.id ?? ''} onChange={e => select(e.target.value)}>
          {rows.map(row => <option key={row.id} value={row.id}>
            {row.spec} · {row.id.slice(0, 12)} · {instant(row.at, 'UTC')} · {label('change', row.state)}
          </option>)}
        </select>
      </label>}
      {error ? <p role="alert">{error}</p> : item ?
        <Review key={item.review_revision} item={item} route={route} done={done} close={close}/> :
        <p role="status">{rows && !selected ? text['change.none'] : text['docs.load']}</p>}
    </>}
  </Dialog>;
}

export function DocumentationButton({ ticket, trial }: { ticket: string; trial: boolean }) {
  // Keep the original kind of draft when another viewer closes the trial.
  const [active, open] = useState<{ trial: boolean }>();
  return <>
    <button className="subtle" onClick={() => open({ trial })}><FileDiff size={16}/>{text[trial ? 'finding.propose' : 'change.title']}</button>
    {active && createPortal(<Changes ticket={ticket} trial={active.trial} close={() => open(undefined)}/>, document.body)}
  </>;
}
