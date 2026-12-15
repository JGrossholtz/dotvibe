import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, FileDiff, RefreshCw } from 'lucide-react';
import type { Specification } from '../../packages/core/specification.js';
import type { Thread } from '../../packages/core/thread.js';
import { text } from './language.js';
import type { EpicColor } from '../../packages/core/epic-colors.js';
import type { EpicChild } from '../../packages/core/epic-plans.js';
import { CandidateDiff } from './integration.js';
import { EpicPlanForm } from './epic-plan.js';
import { request } from './api.js';
import { CopyButton, label } from './shared.js';
import './specification.css';

export function SpecReview({ id, thread, run, target, version }: { id: string; thread: Thread; run: string; target?: string; version?: string | null }) {
  const route = 'tickets/' + id + '/specification';
  const [record, setRecord] = useState<Specification>();
  const [open, expand] = useState(!!target);
  const [confirmed, confirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const reader = useRef(0);
  const attempt = useRef({ revision: '', id: '' });
  async function refresh() {
    const n = ++reader.current;
    try {
      const current = await request<Specification>(route);
      if (n !== reader.current) return;
      setRecord(current);
      if (current.gate !== 'awaiting_approval') confirm('');
      fail('');
    } catch (e) {
      if (n === reader.current) {
        setRecord(undefined);
        confirm('');
        fail((e as Error).message);
      }
    }
  }
  useEffect(() => {
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { reader.current++; window.removeEventListener('focus', refresh); };
  }, [route, thread, run]);

  async function approve() {
    if (!record || record.gate !== 'awaiting_approval' || busy || confirmed !== record.latest.revision) return;
    const { revision, id: proposal } = record.latest;
    if (attempt.current.revision !== revision) attempt.current = { revision, id: crypto.randomUUID() };
    setBusy(true);
    try {
      await request(route + '/approve', { body: { decision: 'approve', proposal }, revision, id: attempt.current.id });
      attempt.current.revision = '';
      confirm('');
      await refresh();
    } catch (e) {
      confirm('');
      await refresh();
      fail((e as Error).message);
    } finally { setBusy(false); }
  }

  async function convert(children: EpicChild[], color: EpicColor) {
    if (!record?.latest.epic || record.gate !== 'awaiting_approval' || busy) return;
    if (attempt.current.revision !== record.latest.revision) {
      attempt.current = { revision: record.latest.revision, id: crypto.randomUUID() };
    }
    setBusy(true);
    fail('');
    try {
      await request('tickets/' + id + '/epic-plan', { body: { action: 'reviewEpic', children, color }, ...attempt.current });
      setRecord(undefined);
      expand(false);
    } catch (e) { fail((e as Error).message); }
    finally { setBusy(false); }
  }

  const command = 'dotvibe ticket revise ' + id;
  const getText = (ref: string) => thread.messages.find(m => m.id === ref)?.text ?? ref;
  const latest = record?.latest;
  return <section id="specification-review" className="spec-review" aria-label={text['spec.title']}>
    <div className="spec-heading">
      <FileDiff size={17}/><strong>{text['spec.title']}</strong>
      {record && <span className={'spec-badge ' + record.gate} role="status">{label('spec', record.gate)}</span>}
      <button className="icon" aria-label={text['spec.refresh']} onClick={refresh}><RefreshCw size={14}/></button>
    </div>
    {error && <p role="alert">{error}</p>}
    {target && latest && latest.revision !== target && <p role="alert">{text['inbox.changed']}</p>}
    {record && latest && (!target || latest.revision === target) && <>
      {record.approval && !record.approval.current && <p className="expired">{text['spec.expired']}</p>}
      {record.gate === 'stale' && <div className="spec-warning">
        {record.reasons.map(reason => <p key={reason}>{label('spec', reason)}</p>)}
        <p>{text['spec.command']}</p>
        <div><code>{command}</code><CopyButton value={command} name={text['spec.copy']}/></div>
      </div>}
      <button className="spec-toggle" aria-expanded={open} onClick={() => { expand(!open); confirm(''); }}>
        {open ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
        {text[open ? 'spec.hide' : latest.epic ? 'epic.review' : 'spec.show']}
      </button>
      {open && <div className="spec-diff">
        {record.decisions.map(choice => {
          const prior = latest.decisions.find(d => d.question === choice.question);
          const changed = record.diff.answers.find(d => d.question === choice.question);
          const before = prior?.answer !== choice.answer ? prior?.answer : changed?.before;
          return <div key={choice.question} className="spec-pair">
            <strong>{getText(choice.question)}</strong>
            {before && <del>{getText(before)}</del>}
            {before ? <ins>{getText(choice.answer)}</ins> : <span>{getText(choice.answer)}</span>}
          </div>;
        })}
        {record.diff.before && record.diff.before !== record.diff.after && <div className="spec-old">
          <strong>{text['spec.previous']}</strong><p>{record.diff.before}</p>
        </div>}
        {latest.proposal && <div className={record.gate === 'stale' ? 'spec-old' : 'spec-new'}>
          <strong>{text[record.gate === 'stale' ? 'spec.earlier' : 'spec.proposed']}</strong><p>{latest.proposal}</p>
        </div>}
        {latest.edits?.map(edit => <section key={edit.path} className="spec-file-edit">
          <strong>{edit.path}</strong>
          <p>{[edit.spec, ...edit.requirements].join(' · ')}</p>
          <CandidateDiff name={edit.path} patch={edit.patch}/>
        </section>)}
        {record.open_question && <p className="hint">{text['spec.unresolved']}</p>}
        {latest.requirements.map(rule => <span className="hint" key={rule.id}>
          {rule.id} · {rule.spec} · {text['spec.revision']} {rule.revision}
        </span>)}
        <div className="spec-refs">
          {text['spec.proposal']} <code title={latest.revision}>{latest.revision.slice(0, 12)}</code>
          {text['spec.candidate']} <code title={latest.candidate_revision}>{latest.candidate_revision.slice(0, 12)}</code>
        </div>
        {record.gate === 'awaiting_approval' && latest.epic && <EpicPlanForm id={id} key={latest.revision} proposal={latest.epic}
          target={version ?? null} busy={busy} approve={convert} cancel={() => expand(false)}/>}
        {record.gate === 'awaiting_approval' && !latest.epic && <>
          <label><input type="checkbox" checked={confirmed === latest.revision} disabled={busy}
            onChange={event => confirm(event.target.checked ? latest.revision : '')}/>{text[latest.edits ? 'spec.confirmCommit' : 'spec.confirm']}</label>
          <button className="primary" onClick={approve} disabled={busy || confirmed !== latest.revision}>
            <Check size={15}/>{text[latest.edits ? 'spec.approveCommit' : 'spec.approve']}
          </button>
        </>}
        {record.approval?.commit && <div className="spec-refs">{text['spec.commit']}
          <code title={record.approval.commit}>{record.approval.commit.slice(0, 12)}</code>
          <CopyButton name={text['spec.copyCommit']} value={record.approval.commit}/>
        </div>}
        {record.approval?.current && <p className="hint">{text['spec.accepted']} {record.approval.author}</p>}
      </div>}
    </>}
  </section>;
}
