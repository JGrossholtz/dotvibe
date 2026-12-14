import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ListChecks, X, ArrowDown, ArrowRightLeft, ArrowUp, GitBranch, GripVertical, LockKeyhole, Pencil, Plus, Tag, Undo2, Zap } from 'lucide-react';
import type { Selection } from '../../packages/core/actions.js';
import type { Backlog } from '../../packages/core/backlog.js';
import type { Board, Card } from '../../packages/core/board.js';
import { request } from './api.js';
import { format, text } from './language.js';
import { Dialog, label, shortId, targetName, TypeMark } from './shared.js';
import './backlog.css';

type Group = Backlog['groups'][number];
type Task = Group['tickets'][number];
type Editor = { plan: Backlog } & (
  { kind: 'version'; group?: Group } |
  { kind: 'move'; ticket: Task; target: Group; before?: string }
);
type Props = {
  board: Board; visible: Map<string, Card>; filtered: boolean; open: (id: string) => void; refresh: () => Promise<void>;
};
type Command = Record<string, unknown>;
type Submit = (body: Command) => void;

export function VersionForm({ group, save, busy, cancel }: {
  group?: Group; save: Submit; busy: boolean; cancel?: () => void;
}) {
  const v = group?.version;
  const [id] = useState(group?.id ?? 'VER-' + crypto.randomUUID());
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries([...new FormData(e.currentTarget)].map(([key, value]) => [key, value || null]));
    save({ action: v ? 'edit_version' : 'create_version', id, ...fields });
  }
  return <form onSubmit={submit}>
    <h2 id={cancel ? 'version-heading' : 'dialog-heading'}>{v ? text['release.edit'] : text['release.new']}</h2>
    <div className="pair">
      <label>{text['release.name']}<input name="name" data-focus required defaultValue={v?.name}/></label>
      <label>{text['release.id']}<input name="id" required readOnly={!!group} defaultValue={id}/></label>
    </div>
    <label>{text['board.description']}<textarea name="description" rows={2} defaultValue={v?.description} required/></label>
    <div className="pair">
      <label>{text['release.date']}<input type="date" name="target_date" defaultValue={v?.target_date ?? ''}/></label>
      <label>{text['release.owner']}<input name="owner" defaultValue={v?.owner ?? ''}/></label>
      <label>{text['release.branch']}<input name="suggested_branch" defaultValue={v?.suggested_branch ?? ''}/></label>
      <label>{text['release.milestone']}<input name="milestone" defaultValue={v?.milestone ?? ''}/></label>
    </div>
    {v && v.state !== 'exploratory' && <>
      <label>{text['board.status']}<select name="state" defaultValue={v.state}>
        {['planned', 'preparing', 'canceled'].map(state =>
          <option value={state} key={state} disabled={state === 'canceled' && !!group?.tickets.length}>{label('release', state)}</option>)}
      </select></label>
      {!!group?.tickets.length && <span className="hint">{text['release.cancelHint']}</span>}
    </>}
    <footer>
      {cancel && <button type="button" className="subtle" disabled={busy} onClick={cancel}>{text['board.cancel']}</button>}
      <button className="primary" disabled={busy}>{v ? text['release.save'] : text['release.create']}</button>
    </footer>
  </form>;
}

function MoveForm({ editor, save, busy }: { editor: Extract<Editor, { kind: 'move' }>; save: Submit; busy: boolean }) {
  const { ticket, target, plan } = editor;
  const [to, setTo] = useState(target.id);
  const [before, setBefore] = useState(editor.before ?? '');
  const [reason, setReason] = useState('');
  const group = plan.groups.find(item => item.id === to)!;
  const suggestion = group.version?.suggested_branch;
  return <form onSubmit={e => {
    e.preventDefault();
    save({ action: 'move_ticket', id: ticket.id, target_version: to, reason, before: before || undefined });
  }}>
    <h2 id="dialog-heading">{text['release.move']}</h2>
    <strong>{ticket.title}</strong>
    <label>{text['board.version']}<select data-focus value={to ?? ''} onChange={e => {
      setTo(e.target.value || null);
      setBefore('');
    }}>
      {plan.groups.map(g => <option key={g.id ?? ''} value={g.id ?? ''}
        disabled={!!g.id && (!g.version || g.version.frozen)}>
        {g.version ? g.version.name + ' · ' + g.id : g.id ?? text['plan.unscheduled']}
      </option>)}
    </select></label>
    <label>{text['release.place']}<select value={before} onChange={e => setBefore(e.target.value)}>
      <option value="">{text['release.end']}</option>
      {group.tickets.map(task => <option value={task.id} key={task.id}>{task.title} · {shortId(task.id)}</option>)}
    </select></label>
    <div className="base-check">
      <span><GitBranch size={16}/>{text['release.keep']}</span><code>{targetName(ticket)}</code>
      {suggestion && suggestion !== ticket.source.target_branch &&
        <span className="plan-warning">{text['release.suggested']} · {suggestion}</span>}
    </div>
    <label>{text['release.why']}<textarea rows={2} required value={reason} onChange={e => setReason(e.target.value)}/></label>
    <footer><button className="primary" disabled={busy || !reason.trim() || to === ticket.target_version}>
      {text['release.saveMove']}
    </button></footer>
  </form>;
}

function Arrows({ version, up, down }: { version?: boolean; up?: () => void; down?: () => void }) {
  const raise = text[version ? 'release.up' : 'release.raise'];
  const lower = text[version ? 'release.down' : 'release.lower'];
  return <>
    <button className="icon" aria-label={raise} title={raise} onClick={up} disabled={!up}><ArrowUp size={16}/></button>
    <button className="icon" aria-label={lower} title={lower} onClick={down} disabled={!down}><ArrowDown size={16}/></button>
  </>;
}

function CheckSummary({ result, board, visible, open, dismiss }: Pick<Props, 'board' | 'visible' | 'open'> & {
  result: Selection; dismiss: () => void;
}) {
  const next = board.tickets.find(t => t.id === result.next?.ticket);
  function reason(item: Selection['skipped'][number]) {
    switch (item.reason) {
      case 'tracking': return text['selection.tracking'];
      case 'manual': return text['selection.manual'];
      case 'dependency': return text['urgent.blocked'] + ' ' + item.depends_on?.map(shortId).join(', ');
      case 'stage': return text['selection.stage'];
      case 'worker': return text['selection.worker'];
      case 'missing_capability': return text['selection.missing'] + ' · ' + item.missing?.join(', ');
      default: return label('error', item.reason);
    }
  }
  return <section className="check-result" aria-label={text['selection.next']}>
    <button className="icon" aria-label={text['board.closeDialog']} onClick={dismiss}><X size={15}/></button>
    {next ? <>
      <button className="next-card" onClick={() => open(next.id)}>
        <code title={next.id}>{shortId(next.id)}</code><strong>{next.title}</strong>
      </button>
      <p>{text['selection.review']}{!visible.has(next.id) && ' · ' + text['selection.filtered']}</p>
      <small>{text['selection.note']}</small>
    </> : <p>{text['selection.empty']}</p>}
    {!!result.skipped.length && <details>
      <summary>{text['selection.skip']}</summary>
      {result.skipped.map(item => <p key={item.ticket}>
        <code title={item.ticket}>{shortId(item.ticket)}</code> · {reason(item)}
      </p>)}
    </details>}
  </section>;
}

export function ReleasePlan({ board, visible, filtered, open, refresh }: Props) {
  const epics = new Map(board.tickets.filter(ticket => ticket.kind === 'epic').map(ticket => [ticket.id, ticket.title]));
  const [selection, setSelection] = useState<Selection>();
  const [plan, setPlan] = useState<Backlog>();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef({ body: '', id: '' });
  const drag = useRef<{ group: Group; task?: Task; revision: string } | null>(null);
  useEffect(() => {
    let active = true;
    setSelection(undefined);
    void request<Backlog>('backlog').then(view => {
      if (active) setPlan(view);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [board]);
  if (!plan) return error ? <p role="alert">{error}</p> : <p>{text['board.loading']}</p>;
  const current = plan;
  const groups = plan.groups;
  const urgent = plan.urgent.filter(ticket => visible.has(ticket.id));
  const disabled = busy || filtered;
  const stale = editor && editor.plan.revision !== plan.revision;
  const close = () => { setEditor(undefined); setError(''); };
  async function check() {
    setBusy(true);
    setError('');
    try {
      const result = await request<Selection>('backlog/selection');
      if (result.revision === current.revision) setSelection(result);
      else {
        setError(text['error.stalePlan']);
        await refresh();
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function save(body: Command) {
    if (busy) return;
    const revision = editor?.plan.revision ?? current.revision;
    const encoded = JSON.stringify([revision, body]);
    if (attempt.current.body !== encoded) attempt.current = { body: encoded, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      await request('backlog', { body, revision, id: attempt.current.id });
      close();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      await refresh().catch(() => {});
    } finally { setBusy(false); }
  }
  function position(group: Group, index: number, step: number, ticket?: Task) {
    if (disabled) return;
    const after = step > 0;
    if (ticket?.immediate) {
      const anchor = urgent[index + step];
      if (!anchor) return;
      return () => save({ action: 'order_immediate', id: ticket.id, [after ? 'after' : 'before']: anchor.id });
    }
    if (group.version?.frozen) return;
    const anchor = (ticket ? group.tickets : groups)[index + step];
    if (!anchor || (!ticket && groups[index + step]?.version?.frozen)) return;
    return () => save({ action: ticket ? 'move_ticket' : 'order_version', id: ticket ? ticket.id : group.id,
      target_version: ticket ? group.id : undefined, [after ? 'after' : 'before']: anchor.id });
  }
  function start(e: DragEvent, group: Group, task?: Task) {
    drag.current = { group, task, revision: current.revision };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task?.id ?? group.id ?? '');
  }
  function drop(e: DragEvent, group: Group, anchor?: Task) {
    e.preventDefault();
    const source = drag.current;
    drag.current = null;
    if (!source || disabled || (group.version?.frozen && !anchor?.immediate)) return;
    if (source.revision !== current.revision) return setError(text['error.stalePlan']);
    const { task } = source;
    if (!!task?.immediate !== !!anchor?.immediate) return;
    if (!task) {
      const index = groups.indexOf(source.group);
      const delta = groups.indexOf(group) - index;
      if (delta) position(source.group, index, delta)?.();
      return;
    }
    const bounds = e.currentTarget.getBoundingClientRect();
    const after = e.clientY >= bounds.top + bounds.height / 2;
    if (task.immediate && anchor) {
      if (anchor.id !== task.id) void save({ action: 'order_immediate', id: task.id, [after ? 'after' : 'before']: anchor.id });
    } else if (source.group.id !== group.id) {
      if (group.id && !group.version) return;
      const before = anchor && group.tickets[group.tickets.indexOf(anchor) + Number(after)]?.id;
      setEditor({ plan: current, kind: 'move', ticket: task, target: group, before });
    } else if (anchor && anchor.id !== task.id) {
      void save({ action: 'move_ticket', id: task.id, target_version: group.id,
        [after ? 'after' : 'before']: anchor.id });
    }
  }
  function ticketRow(ticket: Task, index: number) {
    const group = groups.find(g => g.id === ticket.target_version)!;
    const { id, version } = group;
    const locked = disabled || !!version?.frozen;
    const movable = ticket.immediate ? !disabled : !locked;
    const action = text[ticket.immediate ? 'urgent.restore' : 'urgent.promote'];
    const target = groups.find(g => g.id !== id && (!g.id || g.version && !g.version.frozen));
    return <article data-plan-ticket={ticket.id} key={ticket.id}
      onDragOver={over} onDrop={e => drop(e, group, ticket)}>
      <span className="drag-ticket" draggable={movable} onDragStart={e => start(e, group, ticket)}
        onDragEnd={() => { drag.current = null; }}><GripVertical size={16}/></span>
      <button className="plan-card" onClick={() => open(ticket.id)}>
        <span className="card-meta"><TypeMark type={ticket.kind === 'epic' ? 'epic' : ticket.type}/>
          <code title={ticket.id}>{shortId(ticket.id)}</code><span className={'priority ' + ticket.priority}>{ticket.priority}</span>
        </span>
        <strong>{ticket.title}</strong>
        {ticket.parent && epics.has(ticket.parent) && <span className="epic-tag">
          {format('epic.tag', { name: epics.get(ticket.parent)! })}
        </span>}
        {ticket.immediate && <span className="source-version"><Tag size={12}/>{id ?? text['plan.unscheduled']}</span>}
        {ticket.immediate && !!ticket.depends_on.length && <span className="plan-warning">
          {text['urgent.blocked']} {ticket.depends_on.map(shortId).join(', ')}
        </span>}
        {!!ticket.split.length && <span className="plan-split">{text['release.split']} · {ticket.split.map(child =>
          shortId(child.id) + ' → ' + (child.target_version ?? text['plan.unscheduled'])).join(', ')}</span>}
        {!!ticket.later_dependencies.length && <span className="plan-warning">{text['release.later']} · {ticket.later_dependencies.map(shortId).join(', ')}</span>}
      </button>
      <div className="plan-base"><span className="branch"><GitBranch size={13}/><span>{targetName(ticket)}</span></span>
        {ticket.branch_warning && <span className="plan-warning">{text['release.suggested']} · {version?.suggested_branch}</span>}
      </div>
      <div className="plan-controls">
        {!ticket.closed && <button className="icon promote" aria-label={action} title={action}
          disabled={busy || (filtered && !ticket.immediate)}
          onClick={() => save({ action: ticket.immediate ? 'restore_priority' : 'make_immediate', id: ticket.id })}>
          {ticket.immediate ? <><Undo2 size={16}/>{action}</> : <Zap size={16}/>}
        </button>}
        <Arrows up={position(group, index, -1, ticket)} down={position(group, index, 1, ticket)}/>
        <button className="icon" aria-label={text['release.move']} title={text['release.move']}
          disabled={locked || !target} onClick={() => target && setEditor({ plan: current, kind: 'move', ticket, target })}>
          <ArrowRightLeft size={16}/>
        </button>
      </div>
    </article>;
  }
  const alert = error && <p role="alert">{error}</p>;
  const over = (e: DragEvent) => { if (drag.current && !disabled) e.preventDefault(); };
  return <section className="release-plan" aria-label={text['release.versions']}>
    <div className="plan-intro">
      <span>{text[filtered ? 'release.filtered' : 'release.started']}</span>
      <button className="subtle next-check" disabled={busy} onClick={check}>
        <ListChecks size={16}/>{text['selection.next']}
      </button>
      <button className="subtle" disabled={busy} onClick={() => setEditor({ plan, kind: 'version' })}>
        <Plus size={16}/>{text['release.new']}
      </button>
    </div>
    {!editor && alert}
    {selection?.revision === current.revision && <CheckSummary result={selection} board={board} visible={visible}
      open={open} dismiss={() => setSelection(undefined)}/>}
    {!!urgent.length && <section data-immediate className="release-group">
      <div className="release-title">
        <div className="release-text">
          <h2><Zap size={16}/>{text['label.immediate']}<small>{format('count.tickets', { count: urgent.length })}</small></h2>
          <div className="release-info">{text['urgent.hint']}</div>
        </div>
      </div>
      {urgent.map(ticketRow)}
    </section>}
    {filtered && visible.size === 0 && <p className="plan-empty">{text['board.noResults']}</p>}
    {groups.map((group, i) => {
      const { id, version } = group;
      const locked = disabled || !!version?.frozen;
      const rows = group.tickets.filter(t => visible.has(t.id));
      const promoted = urgent.filter(t => t.target_version === id).length;
      if (filtered && !rows.length) return null;
      return <section className="release-group" key={id ?? ''} data-version={id ?? ''}>
        <div className="release-title" onDragOver={over} onDrop={e => drop(e, group)}>
          <span className="drag-group" draggable={!locked} onDragStart={e => start(e, group)}
            onDragEnd={() => { drag.current = null; }}><GripVertical size={17}/></span>
          <div className="release-text">
            <h2><Tag size={15}/><span>{version?.name ?? id ?? text['plan.unscheduled']}</span>
              <small>{format('count.tickets', { count: rows.length + promoted })}</small></h2>
            <div className="release-info">
              {id && <code title={id}>{shortId(id)}</code>}
              {version ? label('release', version.state) : text[id ? 'release.unlinked' : 'release.unassigned']}
              {version?.target_date && <time dateTime={version.target_date}>{version.target_date}</time>}
              {version?.frozen && <span><LockKeyhole size={13}/> {text['release.frozen']}</span>}
            </div>
          </div>
          <div className="plan-controls">
            <Arrows version up={position(group, i, -1)} down={position(group, i, 1)}/>
            {id && !version?.frozen && <button className="icon" aria-label={text[version ? 'release.edit' : 'release.link']}
              disabled={busy} onClick={() => setEditor({ plan, kind: 'version', group })}><Pencil size={15}/></button>}
          </div>
        </div>
        {!rows.length && <div className="plan-empty" onDragOver={over} onDrop={e => drop(e, group)}>
          {text[promoted ? id ? 'urgent.all' : 'urgent.allUnscheduled' : 'release.empty']}
        </div>}
        {rows.map(ticketRow)}
      </section>;
    })}
    {editor && <Dialog close={close} className="plan-editor">
      {editor.kind === 'move' ? <MoveForm editor={editor} busy={busy || !!stale} save={save}/>
        : <VersionForm group={editor.group} busy={busy || !!stale} save={save}/>}
      {alert}
      {stale && <div role="alert">{text['release.review']}
        <button className="subtle" onClick={close}>{text['release.reload']}</button></div>}
    </Dialog>}
  </section>;
}
