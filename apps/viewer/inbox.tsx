import { Clock3, FileCheck2, Hourglass, Link2, MessageCircleQuestion, UserRound } from 'lucide-react';
import type { Card } from '../../packages/core/board.js';
import type { Decision } from '../../packages/core/inbox.js';
import { text } from './language.js';
import { Deadline, label, shortId } from './shared.js';
import './inbox.css';

export function decisionLink(item: Decision) {
  const values = new URLSearchParams({ decision: item.kind, ticket: item.ticket, revision: item.revision });
  if (item.visit) values.set('visit', item.visit);
  if (item.message) values.set('message', item.message);
  if (item.kind === 'evidence') values.set('artifact', item.artifact);
  return '#' + values;
}

const icons = { question: MessageCircleQuestion, review: FileCheck2, evidence: Hourglass };

export function Inbox({ items, tickets }: { items: Decision[]; tickets: Map<string, Card> }) {
  return <section className="inbox" aria-label={text['inbox.title']}>
    {items.map(item => {
      const link = decisionLink(item);
      const card = tickets.get(item.ticket)!;
      const Icon = icons[item.kind];
      const kind = item.kind === 'review' && !item.message ? 'record' : item.kind;
      return <article className={'inbox-row for-' + item.kind} key={link}>
        <button data-question-id={item.kind === 'question' ? item.message : undefined}
          onClick={() => { location.hash = link; }}>
          <span className="inbox-icon"><Icon size={20}/></span>
          <span className="inbox-summary">
            <span className="inbox-meta">
              <strong>{label('inbox', kind)}</strong>
              <span className={'priority ' + item.priority}>{item.priority}</span>
              <code title={card.id}>{shortId(card.id)}</code>
            </span>
            <strong>{card.title}</strong>
            {item.kind === 'question' && <span className="inbox-prompt">{card.pending_question?.text}</span>}
            {item.kind === 'evidence' && <code>{item.artifact}</code>}
          </span>
          <span className="inbox-owner">
            <span><UserRound size={14}/>{item.owner}</span>
            {item.kind === 'evidence' && item.deadline && <span><Clock3 size={14}/>{text['attachment.expires']} <Deadline at={item.deadline}/></span>}
          </span>
        </button>
        <a href={link} title={item.revision}>
          <Link2 size={15}/>{text['inbox.revision']} <code>{item.revision.slice(0, 10)}</code>
        </a>
      </article>;
    })}
  </section>;
}
