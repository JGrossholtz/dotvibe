import { useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Bot, ChevronRight, FileText, GitBranch, GitCommitHorizontal, Images, MessagesSquare,
  Network, PanelLeft, Tag } from 'lucide-react';
import type { ViewerCard } from '../../packages/core/inbox.js';
import type { Message } from '../../packages/core/thread.js';
import type { Definition, stageAgent } from '../../packages/core/ticket-context.js';
import type { specHistory } from '../../packages/core/spec-history.js';
import { format, number, text } from './language.js';
import { Markdown } from './markdown.js';
import { Dialog, label, shortId, targetName } from './shared.js';
import { useRead } from './use-read.js';
import './ticket-panes.css';

type Document = ReturnType<ReturnType<typeof specHistory>['show']>;
type Page = { id: string; source: string; file: string; commit?: string; approved: boolean };
type Model = { definitions: Definition[] | null; file?: string; commit?: string; proposed?: boolean };

export function TicketReference({ id }: { id: string }) {
  const full = text['ticket.idLabel'] + ' ' + id;
  return <code title={full} aria-label={full}>{shortId(id)}</code>;
}

function AgentDetails({ agent }: { agent: NonNullable<ReturnType<typeof stageAgent>> }) {
  const id = useId();
  return <div className="ticket-agent">
    <button type="button" className="ticket-agent-name" aria-describedby={id} onClick={event => event.currentTarget.focus()}>
      <Bot size={16}/><span>{agent.name}</span>
    </button>
    <dl id={id} className="ticket-agent-details" role="tooltip">
      <div><dt>{text['settings.runner']}</dt><dd>{agent.runner === 'local' ? text['lab.localAgent'] :
        agent.runner ? label('runner', agent.runner) : text['board.none']}</dd></div>
      <div><dt>{text['settings.model']}</dt><dd>{agent.model || text['settings.unset']}</dd></div>
      <div><dt>{text['agent.effort']}</dt><dd>{agent.effort ? label('effort', agent.effort) : text['agent.modelDefault']}</dd></div>
      <div><dt>{text['agent.session']}</dt><dd>{label('policy', agent.session)}</dd></div>
    </dl>
  </div>;
}

export function StageDivider({ stage }: { stage: string }) {
  return <div className="chat-stage-divider" data-chat-stage={stage} role="separator"
    aria-label={format('ticket.stageEntered', { stage: label('stage', stage) })}>
    <span>{format('ticket.stageEntered', { stage: label('stage', stage) })}</span>
  </div>;
}

export function guidedBoard(stages: string[]) {
  return ['test_definition', 'global_test', 'validation', 'deploy'].every(id => stages.includes(id));
}
export function guidedLane(stage: string) {
  return ['test', 'fix'].includes(stage) ? 'dev' : stage === 'validation' ? 'human_validation' : stage;
}

export function TicketStage({ stage, stages }: { stage: string; stages?: string[] }) {
  const guided = stages && guidedBoard(stages);
  if (guided && stages) {
    stages = [...new Set(stages.map(guidedLane))].filter(id => id !== 'abandoned');
    if (stage === 'validation') stage = 'human_validation';
  }
  const position = stages?.indexOf(guided ? guidedLane(stage) : stage) ?? -1;
  return <div className="ticket-stage">
    {position >= 0 && stages && <span className="step-count">{format('ticket.step', {
      index: number(position + 1), total: number(stages.length)
    })}</span>}
    <h3 title={text['board.stage']}>{label('stage', stage)}</h3>
  </div>;
}

export function TicketPanes({ agent, status, context, children, asking, evidence }: {
  status: string; agent?: ReturnType<typeof stageAgent>; context: ReactNode; children: ReactNode; asking?: number; evidence?: boolean;
}) {
  const [info, reveal] = useState(!!evidence);
  useLayoutEffect(() => { if (asking) reveal(false); }, [asking]);
  return <div className={'ticket-panes' + (info ? ' show-context' : '')}>
    <div role="complementary" className="ticket-context" aria-label={text['ticket.info']}>{context}</div>
    <section className="ticket-current" aria-label={text['ticket.current']}>
      <div className="ticket-step">
        {agent && <AgentDetails agent={agent}/>}
        <span className="ticket-status" title={status === 'awaiting_review' ? text['ticket.awaitingReviewHint'] : undefined}>
          {label('status', status)}
        </span>
        <button type="button" className="ticket-switch" onClick={() => reveal(!info)}>
          {info ? <MessagesSquare size={15}/> : <PanelLeft size={15}/>}
          {text[info ? 'ticket.current' : 'ticket.info']}
        </button>
      </div>
      <div className="ticket-action">{children}</div>
    </section>
  </div>;
}

function specState(page: Page) {
  if (!page.commit) return text['ticket.draft'];
  return text[page.approved ? 'ticket.specApproved' : 'ticket.specStarting'];
}

function SpecPage({ id, page, revision }: { id: string; page?: Page; revision?: number }) {
  const { data, error } = useRead<Document>(page ? undefined : 'specs/' + encodeURIComponent(id));
  if (error) return <p role="alert">{error}</p>;
  if (!data && !page) return <p role="status">{text['docs.load']}</p>;
  return <>
    <div className="ticket-provenance">
      {page ? <><strong>{specState(page)}</strong>{page.commit && <code>{page.commit}</code>}</> :
        <span>{text['ticket.project']} · r{number(data!.revision)}</span>}
      <code>{page?.file ?? data?.file}</code>
      {data && revision && data.revision !== revision && <strong>{format('ticket.pinned', { revision })}</strong>}
    </div>
    <Markdown source={page ? page.source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '') : data!.body}
      anchor={null} resolve={() => undefined}/>
  </>;
}

function RecordButton({ id, title, caption, children }: {
  id: string; title?: string; caption?: string; children: ReactNode;
}) {
  const [open, show] = useState(false);
  return <>
    <button type="button" className="context-link" data-record={id} aria-haspopup="dialog" onClick={() => show(true)}>
      <code>{id}</code>{title && title !== id && <span>{title}</span>}{caption && <small>{caption}</small>}
      <ChevronRight size={14}/>
    </button>
    {open && createPortal(<Dialog className="ticket-document" heading="document-heading" close={() => show(false)}>
      <h2 id="document-heading">{id}{title && title !== id && ' · ' + title}</h2>
      {children}
    </Dialog>, document.body)}
  </>;
}

function Architecture({ model, ticket }: { model?: Model; ticket: ViewerCard }) {
  const records = model?.definitions ?? [];
  const explicit = [...new Set([...(ticket.blocks ?? []), ...(ticket.interfaces ?? [])])];
  const missing = explicit.filter(id => !records.some(item => item.id === id));
  return <>
    {records.map(item => <RecordButton id={item.id} key={item.id} title={item.title}
      caption={item.via?.length ? text['ticket.related'] : undefined}>
      <div className="ticket-provenance">
        {model?.commit ? <code>{model.commit}</code> :
          <strong>{text[model?.proposed ? 'ticket.draft' : 'ticket.project']}</strong>}
        <code>{model?.file}</code>
        {item.via?.length && <span>{text['ticket.related']} · {item.via.join(', ')}</span>}
      </div>
      <dl className="definition-fields">{Object.entries(item.fields).map(([field, value]) =>
        <div key={field}><dt>{label('definition', field)}</dt><dd>{value}</dd></div>)}</dl>
    </RecordButton>)}
    {missing.map(id => <p className="hint" key={id}>{id} · {text['docs.unavailable']}</p>)}
    {model?.definitions === null ? <p className="hint">{text['ticket.noModel']}</p> :
      !records.length && !missing.length && <p className="hint">{text['ticket.noArchitecture']}</p>}
  </>;
}

export function TicketInfo({ ticket, version, page, model, answers, evidence, commits, children }: {
  ticket: ViewerCard; version?: string; page?: Page; model?: Model; answers: Message[];
  evidence?: ReactNode; commits?: ReactNode; children?: ReactNode;
}) {
  const specs = page ? [page.id] : ticket.specs ?? [];
  const { data: index } = useRead<{ specs: { id: string; title: string }[] }>(
    specs.length && !page ? 'specs' : undefined, ticket.revision);
  const title = page && /^title: (.+)$/m.exec(page.source)?.[1];
  const branch = ticket.source.work_branch;
  return <>
    <section>
      <h3><FileText size={16}/>{text['board.description']}</h3>
      <p className="ticket-description">{ticket.description || text['board.noDescription']}</p>
      {!!answers.length && <details className="ticket-answers">
        <summary>{text['ticket.answers']} <span className="count">{number(answers.length)}</span></summary>
        {answers.map(m => <p key={m.id}><small>#{number(m.sequence)}</small>{m.text}</p>)}
      </details>}
      <dl className="ticket-meta">
        <div><dt><GitBranch size={14}/>{text[branch ? 'ticket.branch' : 'board.target']}</dt>
          <dd><code>{branch || targetName(ticket)}</code>{branch && <span> → {targetName(ticket)}</span>}</dd></div>
        <div><dt><Tag size={14}/>{text['board.version']}</dt>
          <dd>{ticket.target_version ?? text['plan.unscheduled']}{version && version !== ticket.target_version && ' · ' + version}</dd></div>
      </dl>
    </section>
    <section>
      <h3><BookOpen size={16}/>{text['ticket.specs']}</h3>
      {specs.length ? specs.map(id => <RecordButton key={id} id={id}
        title={title ?? index?.specs.find(item => item.id === id)?.title} caption={
        page ? [specState(page), page.approved && page.commit?.slice(0, 10)].filter(Boolean).join(' · ') :
          ticket.spec_revisions?.[id] ? 'r' + number(ticket.spec_revisions[id]) : undefined}>
        <SpecPage id={id} page={page} revision={ticket.spec_revisions?.[id]}/>
      </RecordButton>) : <p className="hint">{text['ticket.noSpecs']}</p>}
    </section>
    <section>
      <h3><Network size={16}/>{text['ticket.architecture']}
        {model?.proposed && <span className="count">{text['ticket.draft']}</span>}</h3>
      <Architecture ticket={ticket} model={model}/>
    </section>
    <section>
      <h3><Images size={16}/>{text['ticket.artifacts']}</h3>
      {evidence || <p className="hint">{text['ticket.noEvidence']}</p>}
    </section>
    <section>
      <h3><GitCommitHorizontal size={17}/>{text['ticket.commits']}</h3>
      {commits || <p className="hint">{text['ticket.noCommits']}</p>}
    </section>
    {children}
  </>;
}

export function CommitRow({ hash, title, open }: { hash: string; title: string; open: () => void }) {
  return <button type="button" className="context-link" data-commit={hash} title={text['trace.diff']}
    aria-haspopup="dialog" onClick={open}>
    <code>{hash.slice(0, 9)}</code><span>{title}</span><ChevronRight size={14}/>
  </button>;
}
