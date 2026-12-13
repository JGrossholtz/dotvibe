import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, GitBranch, Monitor, Pause, Play, RefreshCw, Square, Terminal } from 'lucide-react';
import type { takeovers } from '../../packages/core/takeover.js';
import { request, subscribe } from './api.js';
import { instant, text } from './language.js';
import { CopyButton, Dialog, label, shortId } from './shared.js';
import { useRead } from './use-read.js';
import './takeover.css';

type Manual = ReturnType<typeof takeovers>;
type View = ReturnType<Manual['view']>;
type Preview = ReturnType<Manual['preview']>;

export function TakeoverButton({ id }: { id: string }) {
  const [open, show] = useState(false);
  return <><button className="subtle" onClick={() => show(true)}><Terminal size={16}/>{text['control.button']}</button>
    {open && createPortal(<Controls id={id} close={() => show(false)}/>, document.body)}</>;
}

function Details({ view }: { view: View }) {
  const command = 'git diff --no-ext-diff --no-textconv ' + view.base + ' --';
  return <section className="ownership-details">
    <div><GitBranch size={16}/><code>{view.branch}</code></div>
    <div><span>{label('handoff', view.workspace_state)}</span><code title={view.candidate}>{view.candidate.slice(0, 12)}</code></div>
    {view.automation_run && <code>{view.automation_run}</code>}
    {view.pending_question && <p>{text['control.awaiting']}</p>}
    {view.queued && <p>{text['control.queue']}</p>}
    {view.gates.length > 0 && <p>{text['control.validation']} · {view.gates.map(g => g === 'human_approval' ? text['trial.human_approval'] : g).join(', ')}</p>}
    {view.last_check && <p>{text['control.previousCheck']} · {view.last_check.result} · {view.last_check.candidate.slice(0, 12)}</p>}
    {!!view.changed_files.length && <>
      <strong>{text['control.files']}</strong>
      <ul>{view.changed_files.map(path => <li key={path}><code>{path}</code></li>)}</ul>
      <p>{text['control.reviewHelp']}</p><CopyButton value={command} name={text['control.diff']}/>
    </>}
    <details><summary>{text['control.pin']}</summary>
      <code>{view.worker}</code><code>{view.visit_id}</code><code>{view.candidate}</code>
    </details>
  </section>;
}

function Review({ preview }: { preview: Preview }) {
  return <section className="ownership-review">
    <div><strong>Codex {preview.version}</strong> · {preview.profile}</div>
    <dl><dt>{text['control.value']}</dt><dd>{preview.model}</dd></dl>
    <p>{text[preview.login === 'local_read_only' ? 'control.localAccount' : 'control.workerAccount']}</p>
    <p>{text['control.sandbox']}</p>
    <p className={preview.network ? 'notice-online' : ''}>{text[preview.network ? 'control.online' : 'control.offline']}</p>
    <details><summary>{text['control.instructions']}</summary>
      <p>{preview.files.join(' · ')}</p><pre>{preview.instructions}</pre>
      <pre>{JSON.stringify(preview.ticket, null, 2)}</pre>
    </details>
    <details><summary>{text['control.messages']} · {preview.messages.length}</summary>
      {preview.messages.map(m => <div key={m.id}><code>{m.author} · {m.id}</code><pre>{m.text}</pre></div>)}
    </details>
    <strong>{text['control.prompt']}</strong>
  </section>;
}

function History({ view }: { view: View }) {
  const last = view.history.at(-1);
  return <>
    {view.notes.length > 0 && <section className="ownership-notes">
      <h3>{text['control.notes']}</h3>
      {view.notes.map(note => <div key={note.id}><p>{note.text}</p><code>{note.id}</code></div>)}
    </section>}
    {last?.reason && <p role="alert">{label('error', last.reason)}</p>}
    {last && <details className="ownership-history">
      <summary>{text['control.history']} · {view.history.length}</summary>
      <ol>{[...view.history].reverse().map(e => <li key={e.run_id + e.action}>
        <strong>{label('control', e.action)}</strong>{e.model && ' · ' + e.model}
        <p>{instant(e.at, 'UTC')} · {e.actor}</p>
        <code>{e.run_id}</code><code>{e.candidate}</code>
        {e.automation_run && <code>{e.automation_run}</code>}
        {e.exit_code != null && <p>{text['turn.exit']} {e.exit_code}</p>}
        {e.reason && <p>{label('error', e.reason)}</p>}
      </li>)}</ol>
    </details>}
  </>;
}

function Controls({ id, close }: { id: string; close: () => void }) {
  const route = 'tickets/' + id + '/takeover';
  const [version, reload] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, show] = useState<Preview>();
  const { data: view, error: loadError } = useRead<View>(route, version);
  const refresh = () => reload(n => n + 1);
  useEffect(() => subscribe(() => 'tickets/' + id + '/events?after=0', update => {
    if (update.type !== 'turn' || update.turn.finished_at || update.turn.events.length === 1) refresh();
  }, setNotice), [id]);
  const access = preview && view?.revision === preview.revision ? preview : undefined;
  async function send(action: string, terminal?: string) {
    if (!view || busy) return;
    setBusy(true);
    fail('');
    try {
      if (action === 'preview') {
        const plan = await request<Preview>(route + '/preview');
        show(plan);
        refresh();
      } else {
        const body = terminal ? { action, terminal, grant: access?.grant } : { action };
        const revision = action === 'stop' ? view.stop_revision! : view.revision;
        await request(route, { revision, id: crypto.randomUUID(), body });
        show(undefined);
        refresh();
      }
    } catch (e) {
      show(undefined);
      fail((e as Error).message);
      refresh();
    } finally { setBusy(false); }
  }
  const phase = view?.phase;
  const reviewing = phase === 'paused' || phase === 'review';
  const attach = 'dotvibe ticket attach ' + id + ' --run ' + view?.run_id;
  return <Dialog close={close} className="ownership" heading="ownership-heading">
    <div className="eyebrow"><Terminal size={17}/>{shortId(id)}{view && ' · ' + label('stage', view.stage)}</div>
    <h2 id="ownership-heading">{text['control.title']}</h2>
    <div className="ownership-heading">
      {phase && <strong role="status">{label('control', phase)}</strong>}
      <button className="subtle" disabled={busy} onClick={() => { show(undefined); fail(''); refresh(); }}>
        <RefreshCw size={14}/>{text['control.refresh']}
      </button>
    </div>
    {(notice || loadError || error) && <p role="alert">{notice || loadError || error}</p>}
    {view && !access && <Details view={view}/>}
    {access ? <>
      <Review preview={access}/>
      <footer>
        <button className="subtle" disabled={busy} onClick={() => show(undefined)}><ChevronLeft size={15}/>{text['control.back']}</button>
        <button className={access.desktop ? 'subtle' : 'primary'} disabled={busy} onClick={() => send('open', 'current')}>
          <Terminal size={16}/>{text['control.use']}
        </button>
        {access.desktop && <button className="primary" disabled={busy} onClick={() => send('open', 'desktop')}>
          <Monitor size={16}/>{text['control.launch']}
        </button>}
      </footer>
    </> : view && <>
      {(phase === 'automatic' || phase === 'busy') && <>
        <p>{text['control.pauseHelp']}</p>
        <button className="primary" disabled={busy} onClick={() => send('pause')}><Pause size={15}/>{text['control.doPause']}</button>
      </>}
      {reviewing && <History view={view}/>}
      {reviewing && <>
        <p>{text[phase === 'paused' && !view.can_open ? 'control.resumeOnly' : 'control.resumeHelp']}</p>
        <footer>
          <button className={phase === 'review' ? 'primary' : 'subtle'} disabled={busy} onClick={() => send('resume')}>
            <Play size={15}/>{text['control.doResume']}
          </button>
          {phase === 'paused' && view.can_open && <button className="primary" disabled={busy} onClick={() => send('preview')}>
            <Terminal size={15}/>{text['control.approval']}
          </button>}
        </footer>
      </>}
      {phase === 'connecting' && <div className="worktree">
        <p>{text['control.connectHelp']}</p><code>{attach}</code><CopyButton value={attach} name={text['control.copy']}/>
      </div>}
      {phase === 'checking' && <p>{text['control.checkModel']}</p>}
      {phase === 'interactive' && <p>{text['control.exitHelp']}</p>}
      {(phase === 'connecting' || phase === 'checking' || phase === 'interactive') &&
        <button className="danger" disabled={busy} onClick={() => send('stop')}><Square size={14}/>{text['control.doStop']}</button>}
      {(phase === 'stopping' || phase === 'uncertain') && <p>{text['control.wait']}</p>}
      {!reviewing && <History view={view}/>}
    </>}
  </Dialog>;
}
