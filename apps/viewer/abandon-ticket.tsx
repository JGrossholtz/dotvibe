import { useState } from 'react';
import { request } from './api.js';
import { text } from './language.js';
import { Dialog } from './shared.js';
import type { ViewerCard } from '../../packages/core/inbox.js';

export function AbandonTicket({ ticket, refresh, disabled }: {
  ticket: ViewerCard; refresh: () => Promise<void>; disabled?: boolean;
}) {
  const [attempt, review] = useState<{ revision: string; key: string }>();
  const [reason, explain] = useState('');
  const [busy, save] = useState(false);
  const [error, fail] = useState('');
  if (ticket.workflow !== 'standard-sdd' || ticket.kind !== 'task' ||
      ['abandoned', 'done', 'deploy'].includes(ticket.stage)) return null;
  async function confirm() {
    if (!attempt || busy || !reason.trim()) return;
    save(true);
    try {
      await request('tickets/' + ticket.id + '/abandon-ticket', {
        revision: attempt.revision, id: attempt.key, body: { reason: reason.trim() }
      });
      review(undefined);
      await refresh();
    } catch (e) { fail((e as Error).message); }
    finally { save(false); }
  }
  return <><button type="button" className="subtle" disabled={disabled} title={disabled ? text['error.ticketAbandonBusy'] : undefined}
    onClick={() => { explain(''); fail(''); review({ revision: ticket.revision, key: crypto.randomUUID() }); }}>
    {text['transition.abandon']}</button>
    {attempt && <Dialog heading="abandon-heading" close={() => { if (!busy) review(undefined); }}>
      <h2 id="abandon-heading">{text['transition.abandon']}</h2><p>{text['ticket.abandonHint']}</p>
      <label>{text['transition.stopReason']}<textarea maxLength={1000} value={reason} disabled={busy}
        onChange={event => explain(event.target.value)}/></label>
      {error && <p role="alert">{error}</p>}
      <div className="ticket-tools"><button className="subtle" disabled={busy} onClick={() => review(undefined)}>{text['board.cancel']}</button>
        <button className="danger" disabled={busy || !reason.trim()} onClick={confirm}>{text['transition.confirmStop']}</button></div>
    </Dialog>}
  </>;
}
