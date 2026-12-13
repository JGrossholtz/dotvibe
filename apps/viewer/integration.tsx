import { useState } from 'react';
import { ArrowRight, CheckCircle2, GitBranch, GitMerge, Pause, ShieldCheck } from 'lucide-react';
import type { transitionView } from '../../packages/core/transitions.js';
import { instant, text } from './language.js';
import { label } from './shared.js';
import './integration.css';

type View = ReturnType<typeof transitionView>;
type Packet = NonNullable<View['integration']>;
type Props = {
  packet: Packet; transitions: View['transitions']; busy: boolean;
  send: (body: object) => Promise<void>;
};

export function CandidateDiff({ patch, name = text['integration.diff'] }: { patch: string; name?: string }) {
  // Retain every byte of the decoded patch, including the final newline.
  const lines = patch.split(/(?<=\n)/);
  return <pre className="candidate-diff" role="region" aria-label={name} tabIndex={0}>
    {lines.length > 5000 ? patch : lines.map((line, i) => <span key={i} className={
      line.startsWith('diff --git') ? 'file' : line.startsWith('@@') ? 'hunk' :
        line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : ''}>{line}</span>)}
  </pre>;
}

function Proof({ packet: p }: { packet: Packet }) {
  if (p.state === 'blocked') return <div role="alert">
    <strong>{text['integration.blocked']}</strong>
    {p.blockers.map(code => <p key={code}>{label('integration', code)}</p>)}
  </div>;
  const { check, review, decision } = p;
  return <>
    <div className="candidate-heading">
      <h3>{text[p.state === 'review' ? 'integration.title' : p.state === 'validation'
        ? 'integration.confirmTitle' : 'integration.updateTitle']}</h3>
      <span><CheckCircle2 size={14}/>{check.result} · {check.test}</span>
    </div>
    <p>{text[p.state === 'review' ? 'integration.reviewHint' : p.state === 'validation'
      ? 'integration.approvalHint' : 'integration.mergeHint']}</p>
    <dl className="candidate-refs">
      <div><dt><GitBranch size={14}/>{text['integration.local']} · {p.target}</dt><dd><code>{p.base}</code></dd></div>
      <ArrowRight size={16}/>
      <div><dt>{text['coverage.candidate']}</dt><dd><code>{p.candidate}</code></dd></div>
    </dl>
    <details className="candidate-evidence"><summary>{text['checks.evidence']} · {check.command.join(' ')}</summary>
      <p>{text['transition.run']} · {check.run_id}</p>
      <p>{text['coverage.finished']} · {instant(check.finished_at, 'UTC')}</p>
      <p>{text['coverage.knowledge']}<code>{check.knowledge_revision}</code></p>
      {check.inputs.map(file => <p key={file.path}>{file.path}<code>{file.sha256}</code></p>)}
      {p.tests.map(test => <p key={test.test}>{test.test} · {test.run}<code>{test.sha256}</code></p>)}
      <p>{text['integration.patch']}<code>{p.patch_digest}</code></p>
      <p>{text['integration.revision']}<code>{p.digest}</code></p>
    </details>
    {review && <p>{text['integration.reviewed']} {review.author} · {instant(review.at, 'UTC')}</p>}
    {decision && <div className="candidate-decision">
      <p><ShieldCheck size={16}/>{text['integration.accepted']} {decision.author} · {instant(decision.at, 'UTC')}</p>
      <p>{text['integration.decision']}<code>{decision.digest}</code></p>
    </div>}
    <CandidateDiff patch={p.patch}/>
  </>;
}

export function Integration({ packet, transitions, busy, send }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const { state, digest, decision } = packet;
  const disabled = busy || !reason.trim();
  const result = state === 'review' ? 'ready' : state === 'validation' ? 'approved' : 'merged';
  const actions = state === 'review' || transitions.changes_requested ? ['changes_requested'] : ['rejected', 'revise_spec'];
  return <section className="candidate-panel">
    <Proof packet={packet}/>
    <label>{text['transition.reason']}<input value={reason} onChange={e => setReason(e.target.value)}
      maxLength={1000} placeholder={text['transition.reasonHint']}/></label>
    {(state === 'validation' || state === 'merge') && <label className="candidate-consent">
      <input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)}/>
      <span>{text[state === 'merge' ? 'integration.confirmBranch' : 'integration.confirm']}
        <code>{packet.target} · {packet.candidate}</code></span>
    </label>}
    <footer>
      <button className="subtle" disabled={disabled}
        onClick={() => send({ action: 'pause', reason })}><Pause size={15}/>{text['transition.pause']}</button>
      {actions.map(exit => transitions[exit] && <button className="subtle" key={exit} disabled={disabled}
        onClick={() => send({ result: exit, reason })}>{text['transition.return']} {label('stage', transitions[exit])}</button>)}
      {state !== 'blocked' && <button className="primary" disabled={disabled || (state !== 'review' && !confirm)}
        onClick={() => send({ result, candidate: digest, decision: decision?.digest, reason })}>
        {state === 'review' ? <ArrowRight size={16}/> : state === 'validation' ? <ShieldCheck size={16}/> : <GitMerge size={16}/>}
        {text[state === 'review' ? 'integration.recommend' : state === 'validation'
          ? 'integration.approve' : 'integration.advance']}</button>}
    </footer>
  </section>;
}

export function Integrated({ attempts }: Pick<View, 'attempts'>) {
  const receipt = attempts.find(m => m.transition.outcome === 'applied' && m.transition.integration);
  const result = receipt?.transition.integration;
  if (!receipt || !result) return null;
  return <section className="candidate-decision">
    <h3><GitMerge size={16}/>{text['integration.done']}</h3>
    <p>{receipt.author} · {instant(receipt.at, 'UTC')} · {result.target}</p>
    <p>{text['integration.base']}<code>{result.base}</code></p>
    <p>{text['coverage.candidate']}<code>{result.candidate}</code></p>
    <p>{text['integration.decision']}<code>{result.decision_digest}</code></p>
    <p>{text['integration.receipt']}<code>{result.operation}</code></p>
  </section>;
}
