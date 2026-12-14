import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, FolderOpen, GitBranch, GitPullRequest, ListChecks, RotateCcw, SquarePen } from 'lucide-react';
import { ReviewButton } from './pr-review.js';
import { SelectionButton } from './selection.js';
import { RevisionButton } from './workflow-review.js';
import { MigrationButton } from './migration.js';
import { TakeoverButton } from './takeover.js';
import { StageButton } from './stage-actions.js';
import { DocumentationButton } from './document-changes.js';
import { RecordLinks } from './record-links.js';
import { TicketInfo, TicketPanes } from './ticket-panes.js';
import type { ticketContext } from '../../packages/core/ticket-context.js';
import { useRead } from './use-read.js';
import { TicketCommits, TraceButton } from './trace.js';
import { LinkedAssignment } from './identity.js';
import type { Board } from '../../packages/core/board.js';
import type { Decision, ViewerCard } from '../../packages/core/inbox.js';
import type { Workspace } from '../../packages/core/worktrees.js';
import { text, instant } from './language.js';
import { request } from './api.js';
import { ExpiringFile } from './attachments.js';
import { Discussion } from './discussion.js';
import { CopyButton, Deadline, Dialog, label, shortId, targetName, TypeMark } from './shared.js';

type Panel = { close: () => void; refresh: () => Promise<void> };
export const types = ['feature', 'bug', 'documentation', 'prototype'];
export const priorities = ['P0', 'P1', 'P2', 'P3'];

export function CreateTask({ board, initial, close, refresh, print }: {
  board: Board; initial: string; print?: boolean; close: () => void; refresh: (id: string) => Promise<void>;
}) {
  const [type, setType] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef({ body: '', id: '' });
  const targets = board.targets.filter(ref => !print || (ref.branch === 'main' && !ref.remote));
  const preferred = targets.findIndex(ref => ref.branch === board.project.default_branch && !ref.remote);
  const workflow = type === 'prototype' ? 'prototype' : 'standard-sdd';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const target = targets[Number(data.get('target'))];
    if (!target) return;
    const deadline = data.get('deadline');
    const body = {
      deadline: deadline ? deadline + ':00Z' : undefined,
      type, workflow, title: data.get('title'), description: data.get('description'), priority: data.get('priority'),
      remote: target.remote, branch: target.branch,
      targetVersion: data.get('version') || undefined, assignee: data.get('assignee') || undefined
    };
    const encoded = JSON.stringify(body);
    if (attempt.current.body !== encoded) attempt.current = { body: encoded, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const created = await request<{ id: string }>('tickets', { body, revision: board.revision, id: attempt.current.id });
      await refresh(created.id);
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  }
  return <Dialog close={close} className="create">
    <div className="eyebrow"><SquarePen size={16}/> {board.project.repository}</div>
    <h2 id="dialog-heading">{initial === 'prototype' ? text['board.prototype'] : text['board.new']}</h2>
    <form onSubmit={submit}>
      <label>{text['board.title']}<input name="title" data-focus required placeholder={text['board.titleHint']}/></label>
      <label>{text['board.description']}<textarea name="description" rows={3} placeholder={text['board.descriptionHint']}/></label>
      <div className="pair">
        <label>{text['board.type']}<select aria-label={text['board.type']} disabled={print || initial === 'prototype'} value={type} onChange={e => setType(e.target.value)}>
          {types.map(k => <option key={k} value={k}>{label('type', k)}</option>)}
        </select></label>
        <label>{text['board.priority']}<select aria-label={text['board.priority']} name="priority" defaultValue="P2">
          {priorities.map(k => <option key={k}>{k}</option>)}
        </select></label>
      </div>
      <label>{text['board.target']}<select aria-label={text['board.target']} name="target" required defaultValue={String(Math.max(0, preferred))}>
        {targets.map(({ remote, branch }, index) => <option key={index} value={index}>
          {(remote ?? text['board.local']) + '/' + branch}
        </option>)}
      </select></label>
      <p className="hint">{targets.length ? text['board.targetHelp'] : text['board.noTarget']}</p>
      <div className="pair">
        <label>{text['board.version']}<input name="version" placeholder={text['plan.unscheduled']} list="versions"/></label>
        <datalist id="versions">{board.version_order.map(v => v && <option key={v}>{v}</option>)}</datalist>
        <label>{text['board.assignee']}<input name="assignee" placeholder={text['board.unassigned']}/></label>
      </div>
      <label>{text['board.deadline']}<input type="datetime-local" name="deadline"/></label>
      <div className="workflow"><ListChecks size={16}/>{text['board.workflow']} <code>{workflow}</code></div>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" className="subtle" onClick={close}>{text['board.cancel']}</button>
        <button className="primary" type="submit" disabled={busy || !targets.length}>{busy ? text['board.saving'] : text['board.save']}<ArrowRight size={16}/></button>
      </footer>
    </form>
  </Dialog>;
}

function PullRequest({ ticket, offline }: { ticket: ViewerCard; offline: boolean }) {
  const { remote, work_branch, remote_fingerprint, github_repository: repo, pull_request: number } = ticket.source;
  if (!remote || !work_branch || (!number && !remote_fingerprint)) return null;
  const command = 'dotvibe ticket draft-pr ' + ticket.id;
  const valid = typeof repo === 'string' && /^[\w-]+\/[\w.-]+$/.test(repo) && !/\/\.{1,2}$/.test(repo)
    && typeof number === 'number' && Number.isSafeInteger(number) && number > 0;
  return <section className="worktree pull-request" aria-label={text['draft.heading']}>
    <h3><GitPullRequest size={15}/> {text['draft.heading']}</h3>
    <code>{work_branch} → {targetName(ticket)}</code>
    {number ? <>
      {valid ? <a href={'https://github.com/' + repo + '/pull/' + number}
        rel="noopener noreferrer" target="_blank">{repo}#{number}</a> : <strong>#{number}</strong>}
      <p className="hint">{text['draft.saved']}</p>
      {valid && remote_fingerprint && ticket.source.github_repository_id && <ReviewButton id={ticket.id}/>}
    </> : offline ? <p className="hint">{text['draft.offline']}</p> : <>
      <p className="hint">{text['draft.instructions']}</p>
      <code>{command}</code>
      <CopyButton value={command} name={text['draft.copy']}/>
    </>}
  </section>;
}

export function TicketDetail({ ticket, decision, offline, allowSpec, close, refresh }: Panel & {
  ticket: ViewerCard; decision?: Decision; offline: boolean; allowSpec: boolean
}) {
  const [review, showReview] = useState(false);
  const opening = useRef({ revision: '', key: '' });
  const [workspace, setWorkspace] = useState<Workspace>();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string>();
  const [error, setError] = useState('');
  const manual = ticket.workflow === 'prototype';
  const abandoned = ticket.stage === 'abandoned';
  const task = ticket.kind === 'task';
  const entry = task && ticket.workflow === 'standard-sdd' && ticket.stage === 'backlog';
  const spec = task && ticket.workflow === 'standard-sdd' && ticket.stage === 'spec' && ticket.visit_id
    ? { visit: ticket.visit_id, pinned: !!ticket.workflow_snapshot, allowed: allowSpec, open: review, show: showReview } : undefined;
  const visit = task && !manual && ticket.visit_id && ticket.selected_worker && ticket.workflow_snapshot;
  const active = visit && !abandoned && ticket.status !== 'done';
  async function act(action: 'open' | 'abandon' | 'reopen') {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (entry && opening.current.revision !== ticket.revision) {
        opening.current = { revision: ticket.revision, key: crypto.randomUUID() };
      }
      const result = await request<Workspace>('tickets/' + ticket.id + '/' + action, {
        body: action === 'abandon' ? { reason } : {}, revision: ticket.revision,
        id: entry ? opening.current.key : crypto.randomUUID()
      });
      setWorkspace(action === 'abandon' ? undefined : result);
      setReason(undefined);
      await refresh();
      if (entry && allowSpec) showReview(true);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const folder = workspace && workspace.branch === ticket.source.work_branch && <div className="worktree">
    <code>{workspace.branch}</code><code>{workspace.base}</code><code>{workspace.path}</code>
    <CopyButton name={text['board.copy']} value={workspace.path}/>
    {workspace.trial_path && <><strong>{text['selection.trialPath']}</strong><code>{workspace.trial_path}</code>
      <CopyButton name={text['trial.trialCopy']} value={workspace.trial_path}/></>}
  </div>;
  const openButton = task && !entry && !ticket.depends_on.length && !folder && reason === undefined &&
    (abandoned && manual ? <button className="primary" disabled={busy} onClick={() => act('reopen')}>
      <RotateCcw size={16}/>{text['board.reopen']}</button>
    : (active || ['backlog', 'trial', 'prepare', 'spec'].includes(ticket.stage)) && <button className="primary" disabled={busy} onClick={() => act('open')}>
      <FolderOpen size={16}/>{text['board.open']}</button>);

  const { data: context, error: contextError } = useRead<ReturnType<typeof ticketContext>>(
    'tickets/' + ticket.id + '/context', ticket.revision);
  return <Dialog close={close} className="detail ticket-window">
    <div className="ticket-heading">
      <div className="eyebrow"><TypeMark type={ticket.kind === 'epic' ? 'epic' : ticket.type}/><code title={ticket.id}>{shortId(ticket.id)}</code>
        <span className="count">{ticket.priority}</span><span className="ticket-status">{label('status', ticket.status)}</span>
        {ticket.immediate && <span className="urgent-badge">{text['label.immediate']}</span>}
        <CopyButton name={text['board.copyId']} value={ticket.id}/><TraceButton id={ticket.id}/><RecordLinks id={ticket.id}/>
      </div>
      <h2 id="dialog-heading">{ticket.title}</h2>
    </div>
    <Discussion spec={spec} id={ticket.id} revision={ticket.revision} decision={decision} trial={manual && task && ticket.stage === 'trial'}>
      {({ discussion, answers, files }) => <TicketPanes stage={ticket.stage} stages={context?.stages} evidence={decision?.kind === 'evidence'}
        context={<TicketInfo ticket={ticket} version={context?.version} model={context} answers={answers}
          evidence={decision?.kind === 'evidence' ? <>
            <div className="inbox-proof">
              <strong>{text['inbox.evidence']}</strong><code>{decision.artifact}</code>
              <code title={decision.revision}>{decision.revision.slice(0, 12)}</code>
              {decision.deadline && <Deadline at={decision.deadline}/>}
              <ExpiringFile decision={decision}/>
            </div>{files}
          </> : files} commits={<TicketCommits ticket={ticket.id} revision={ticket.revision}/>}>
          {contextError && <p role="alert">{contextError}</p>}
          <dl className="attributes">
            {ticket.deadline && <div><dt>{text['board.deadline']}</dt><dd><Deadline at={ticket.deadline}/></dd></div>}
            <div><dt>{text['board.assignee']}</dt><dd>{ticket.assignees.join(', ') || text[ticket.assignment.known ? 'board.unassigned' : 'identity.unknown']}</dd></div>
          </dl>
          <LinkedAssignment ticket={ticket} offline={offline} refresh={refresh}/>
          <div className="workflow"><ListChecks size={16}/>{text['board.workflow']} <code>{ticket.workflow_revision}</code></div>
          {ticket.prototype_handoff && <p className="history">{text['trial.history']} · {ticket.prototype_handoff.from}
            {' → '}{ticket.prototype_handoff.to} · {instant(ticket.prototype_handoff.at, 'UTC')}</p>}
          {!!ticket.priority_history.length && <section><h3>{text['urgent.history']}</h3>
            {ticket.priority_history.map((item, index) => <p className="history" key={index}>
              <strong>{text[item.action === 'make_immediate' ? 'urgent.made' :
                item.action === 'closed' ? 'urgent.ended' : 'urgent.restored']}</strong>
              {' · '}{item.actor} · {instant(item.at, 'UTC')}
            </p>)}
          </section>}
          {!!ticket.target_history?.length && <section><h3>{text['release.history']}</h3>
            {ticket.target_history.map((item, index) => <p className="history" key={index}>
              <strong>{item.from ?? text['plan.unscheduled']} → {item.to ?? text['plan.unscheduled']}</strong>
              {' · '}{item.actor} · {instant(item.at, 'UTC')}<span>{item.reason}</span>
            </p>)}
          </section>}
          {ticket.prototype_history?.length && <section><h3>{text['board.trialHistory']}</h3>
            {ticket.prototype_history.map(item => <p className="history" key={item.id}>
              <strong>{label('board.history', item.action)}</strong> · {item.actor} · {instant(item.at, 'UTC')}
              {item.reason && <span>{item.reason}</span>}
            </p>)}
          </section>}
        </TicketInfo>}>
        <div className="overview">
          {!task && <p className="hint">{text['board.noWrite']}</p>}
          {!!ticket.depends_on.length && <p className="hint">{text['board.blocked']} {ticket.depends_on.join(', ')}</p>}
          {entry && !ticket.depends_on.length && <div className="spec-entry">
            <button className="primary" disabled={busy || (offline && !!ticket.source.remote)}
              onClick={() => act('open')}><GitBranch size={16}/>{text[busy ? 'clarify.preparing' : 'clarify.start']}</button>
            <p>{text[offline && ticket.source.remote ? 'clarify.remote' : 'clarify.entry']}</p>
            {error && <p role="alert">{error}</p>}
          </div>}
          {spec && (folder || openButton)}
          {spec && error && <p role="alert">{error}</p>}
          {!spec && folder}
          {!spec && !entry && error && <p role="alert">{error}</p>}
          {reason !== undefined && <label>{text['board.reason']}
            <input value={reason} onChange={e => setReason(e.target.value)}/>
          </label>}
          <div className="ticket-tools">
            {task && <DocumentationButton ticket={ticket.id} trial={manual && ticket.stage === 'trial'}/>}
            {manual && task && ['trial', 'prepare'].includes(ticket.stage) && <SelectionButton id={ticket.id} offline={offline} refresh={refresh}/>}
            {visit && <StageButton id={ticket.id} refresh={refresh}/>}
            {active && <RevisionButton id={ticket.id} refresh={refresh}/>}
            {active && <TakeoverButton id={ticket.id}/>}
            {((active && !ticket.prototype_handoff) ||
              (manual && ticket.prototype_origin && ticket.stage === 'trial')) &&
              <MigrationButton id={ticket.id} restore={manual} refresh={refresh}/>}
            {manual && task && ticket.stage === 'trial' && <button className="danger" disabled={busy || reason?.trim() === ''}
              onClick={() => reason === undefined ? setReason('') : act('abandon')}>{text['board.abandon']}</button>}
            {reason !== undefined && <button className="subtle" onClick={() => setReason(undefined)}>{text['board.cancel']}</button>}
            {!spec && openButton}
          </div>
          {visit && !abandoned && <PullRequest ticket={ticket} offline={offline}/>}
        </div>
        {discussion}
      </TicketPanes>}
    </Discussion>
  </Dialog>;
}
