import type { ChangePreview } from '../../packages/core/doc-preview.js';
import type { findings } from '../../packages/core/findings.js';
import { CopyButton } from './shared.js';
import { instant, text } from './language.js';

type Source = NonNullable<ChangePreview['prototype']>;
type Available = ReturnType<typeof findings>;
export type Choices = { observations: string[]; artifacts: string[]; child?: { id: string; title: string } };

export function startingChoices(source?: Source): Choices {
  return {
    observations: source?.observations.map(o => o.id) ?? [],
    artifacts: source?.artifacts.map(a => a.id) ?? [],
    child: source ? source.child : { id: '', title: '' }
  };
}

function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(existing => existing !== id) : [...ids, id];
}

function Revision({ note }: { note: Available['observations'][number] }) {
  const { candidate, workspace_state } = note.finding;
  return <small>{note.author} · <code title={candidate}>{candidate.slice(0, 10)}</code>
    {' · '}{text[workspace_state === 'clean' ? 'handoff.clean' : 'handoff.dirty']}</small>;
}

export function FindingPicker({ available, value, set, locked, busy }: {
  available: Available; value: Choices; set: (choices: Choices) => void; locked: boolean; busy: boolean
}) {
  const { observations, artifacts, child } = value;
  const command = ['dotvibe ticket ask', available.ticket, ...observations.map(id => '--observation ' + id), '--text -'].join(' ');
  function choose(id: string) {
    const next = toggle(observations, id);
    const keep = artifacts.filter(key => available.artifacts.some(a => a.id === key && next.includes(a.message_id)));
    set({ ...value, observations: next, artifacts: keep });
  }
  return <>
    <fieldset className="finding-picker" disabled={busy}>
      <legend>{text['finding.select']}</legend>
      {!available.observations.length && <p className="hint">{text['finding.empty']}</p>}
      {available.observations.map(note => <div key={note.id}>
        <label className="candidate-consent">
          <input type="checkbox" checked={observations.includes(note.id)} onChange={() => choose(note.id)}/>
          <span>{note.text}<Revision note={note}/></span>
        </label>
        {available.artifacts.filter(a => a.message_id === note.id).map(a => <label key={a.id} className="candidate-consent evidence-option">
          <input type="checkbox" checked={artifacts.includes(a.id)} disabled={!observations.includes(note.id)}
            onChange={() => set({ ...value, artifacts: toggle(artifacts, a.id) })}/>
          <span>{a.id} · {a.media_type}<small>{text['finding.reference']}</small></span>
        </label>)}
      </div>)}
      {observations.length > 0 && observations.every(id => available.observations.some(o => o.id === id)) &&
        <details className="finding-assist">
          <summary>{text['finding.assist']}</summary>
          <p>{text['finding.request']}</p>
          <code aria-label={text['finding.command']}>{command}</code>
          <CopyButton name={text['trial.copyCommand']} value={command}/>
        </details>}
    </fieldset>
    <div className="change-modes">
      <button disabled={busy || locked} aria-pressed={!!child}
        onClick={() => !child && set({ ...value, child: { id: '', title: '' } })}>{text['finding.child']}</button>
      <button disabled={busy || locked} aria-pressed={!child}
        onClick={() => set({ ...value, child: undefined })}>{text['finding.existing']}</button>
    </div>
    {child && <div className="pair">
      <label>{text['finding.id']}
        <input disabled={busy} value={child.id} maxLength={120} placeholder="SPEC-PRINT-002"
          onChange={e => set({ ...value, child: { ...child, id: e.target.value } })}/>
      </label>
      <label>{text['finding.title']}
        <input disabled={busy} value={child.title} maxLength={240}
          onChange={e => set({ ...value, child: { ...child, title: e.target.value } })}/>
      </label>
    </div>}
  </>;
}

export function Observed({ source, close }: { source: Source; close?: () => void }) {
  return <section className="finding-origin" aria-label={text['finding.observed']}>
    <strong>{text['finding.observed']} · {source.ticket}</strong>
    {source.observations.map(note => <div key={note.id}>
      <p>{note.text}</p>
      <Revision note={note}/>
      {close ? <a href={'#' + note.id} onClick={close}>{note.id}</a> : <code>{note.id}</code>}
    </div>)}
    {source.artifacts.map(a => <details key={a.id}>
      <summary>{a.id} · {text['finding.reference']}</summary>
      <code>{a.sha256}</code>
      <small>{text['finding.expires']} · {instant(a.expires_at, 'UTC')}</small>
    </details>)}
    {source.parent && <strong>{text['finding.parent']} · {source.parent.id} · r{source.parent.revision}</strong>}
  </section>;
}
