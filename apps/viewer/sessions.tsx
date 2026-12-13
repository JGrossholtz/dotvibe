import { useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Square } from 'lucide-react';
import type { Turn } from '../../packages/core/turns.js';
import { text, format, locale } from './language.js';
import { request } from './api.js';
import { label } from './shared.js';
import './sessions.css';

const time = new Intl.DateTimeFormat(locale, { timeStyle: 'medium' });

export function SessionPanel({ turns }: { turns: Turn[] }) {
  const [selected, select] = useState('');
  const [expanded, expand] = useState(false);
  const [error, fail] = useState('');
  const [pending, setPending] = useState(false);
  const run = turns.find(t => t.run_id === selected) ?? turns[0]!;
  async function stop() {
    setPending(true);
    fail('');
    try {
      await request('tickets/' + run.ticket + '/turns/' + run.run_id + '/cancel', {
        revision: run.revision, id: crypto.randomUUID(), body: {}
      });
    } catch (e) { fail((e as Error).message); }
    finally { setPending(false); }
  }
  return <section className="session-panel" aria-label={text['turn.title']}>
    <div className="session-heading">
      <Activity size={17}/><strong>{text['turn.title']}</strong>
      <span className={'turn-state ' + run.status} role="status">{label('turn', run.status)}</span>
    </div>
    {turns.length > 1 && <select aria-label={text['turn.select']} value={run.run_id}
      onChange={event => { select(event.target.value); fail(''); }}>
      {turns.map(item => <option key={item.run_id} value={item.run_id}>
        {time.format(new Date(item.events[0]!.at))} · {item.run_id.slice(0, 12)} · {label('turn', item.status)}
      </option>)}
    </select>}
    <div className="turn-model">{run.runner} {run.version} · {run.model}</div>
    {run.output && !run.discussion && <p>{run.output.text}</p>}
    {run.reason && <p role="alert">{label('error', run.reason)}</p>}
    <div className="turn-controls">
      <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
        {expanded ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
        {text[expanded ? 'turn.hide' : 'turn.show']}
      </button>
      {run.status === 'running' && <button className="turn-stop" disabled={pending} onClick={stop}>
        <Square size={13}/>{text['turn.stop']}
      </button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {expanded && <div className="turn-log">
      <code>{run.run_id}</code>
      {run.discussion && <p className="turn-model">
        <span>{label('turn', run.discussion.recovery ? 'recovery' : run.discussion.mode)}</span> · {format('turn.new', { count: run.discussion.sent.length })}
        {run.discussion.acknowledged_seq !== undefined && <> · {text['turn.through']} #{run.discussion.acknowledged_seq}</>}
      </p>}
      <ol>{run.events.map(event => <li key={event.sequence}>
        <time dateTime={event.at}>{time.format(new Date(event.at))}</time>
        <span>{label('turn', event.type)}</span>
      </li>)}</ol>
      {run.exit_code != null && <span>{text['turn.exit']} {run.exit_code}</span>}
    </div>}
  </section>;
}
