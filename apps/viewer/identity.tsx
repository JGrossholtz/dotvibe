import { useState } from 'react';
import { UserRound } from 'lucide-react';
import type { ViewerBoard, ViewerCard } from '../../packages/core/inbox.js';
import { request } from './api.js';
import { text } from './language.js';
import { Deadline, Dialog } from './shared.js';

type Preferences = {
  board: ViewerBoard; close: () => void; saved: (local: string | null) => Promise<void>;
};

export function Identity({ board, close, saved }: Preferences) {
  const [identity] = useState(board.identity);
  const [local, setLocal] = useState(identity.local ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const choices = [...new Set(board.tickets.flatMap(t => t.assignees).filter(a => a.startsWith('local:')))].sort();
  const valid = /^local:[\p{L}\p{N}_.-]{1,128}$/u.test(local);
  async function save(value: string | null) {
    if (busy || (value && !valid)) return;
    setBusy(true);
    setError('');
    try {
      await request('identity', { body: { local: value }, revision: identity.revision, id: crypto.randomUUID() });
      await saved(value);
      close();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <Dialog close={close}>
    <h2 id="dialog-heading"><UserRound size={19}/> {text['identity.title']}</h2>
    <form onSubmit={event => { event.preventDefault(); if (valid) void save(local); }}>
      <p>{text['identity.hint']}</p>
      <label>{text['identity.local']}
        <input data-focus required value={local} list="local-ids" placeholder={text['identity.sample']}
          onChange={event => setLocal(event.target.value)} autoComplete="off"/>
      </label>
      <datalist id="local-ids">{choices.map(id => <option value={id} key={id}/>)}</datalist>
      {local && !valid && <p className="hint">{text['identity.invalid']}</p>}
      {identity.github && <p>{text['identity.github']} · <code>{identity.github}</code></p>}
      {error && <p role="alert">{error}</p>}
      <footer>
        {identity.local && <button className="subtle" disabled={busy} type="button" onClick={() => save(null)}>
          {text['identity.clear']}
        </button>}
        <button className="primary" disabled={!valid || busy}>{text['identity.save']}</button>
      </footer>
    </form>
  </Dialog>;
}

export function LinkedAssignment({ ticket, offline, refresh }: {
  ticket: ViewerCard; offline: boolean; refresh: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { assignment: link, assignment_source: source } = ticket;
  if (!source) return null;
  async function check() {
    if (!link.revision || offline || busy) return;
    setBusy(true);
    setError('');
    try {
      await request('tickets/' + ticket.id + '/assignments/refresh', {
        revision: link.revision, id: crypto.randomUUID(), body: {}
      });
      await refresh();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="assignment">
    <strong>{text[source.kind === 'github_issue' ? 'identity.issue' : 'identity.pr']} #{source.number}</strong>
    <code>{link.repository ?? text['identity.noRepo']}</code>
    {link.checked_at && <small>{text['identity.last']} · <Deadline at={link.checked_at}/></small>}
    {link.stale && <small>{text['identity.stale']}</small>}
    <button className="subtle" disabled={offline || !link.repository || busy} onClick={check}>{text['identity.refresh']}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
