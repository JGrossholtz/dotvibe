import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Film, Image as Photo, Paperclip, ZoomIn, ZoomOut } from 'lucide-react';
import type { Decision } from '../../packages/core/inbox.js';
import type { attachments } from '../../packages/core/attachments.js';
import { formatFor, formats, type Format } from '../../packages/core/media.js';
import type { Message, Thread } from '../../packages/core/thread.js';
import { authHeaders } from './api.js';
import { format, text } from './language.js';
import { Deadline, Dialog } from './shared.js';
import { useRead } from './use-read.js';
import './attachments.css';

type Inventory = ReturnType<ReturnType<typeof attachments>['list']>;
type Item = Inventory['artifacts'][number];
const files = (ticket: string) => 'tickets/' + ticket + '/artifacts';
const size = (count: number) => count % 1048576 === 0 ? format('attachment.mib', { value: count / 1048576 })
  : count % 1024 === 0 ? format('attachment.kib', { value: count / 1024 }) : format('count.bytes', { count });
const icons = { txt: FileText, pdf: FileText, mp4: Film, png: Photo };

async function checksum(bytes: ArrayBuffer) {
  const sha = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(sha), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function transfer(route: string, options: RequestInit) {
  const response = await fetch('/v1/' + route, {
    ...options, redirect: 'error', cache: 'no-store', headers: { ...authHeaders(), ...options.headers },
    signal: AbortSignal.any([AbortSignal.timeout(20000), ...(options.signal ? [options.signal] : [])])
  }).catch(() => { throw new Error(text['attachment.network']); });
  if (!response.ok) throw new Error((await response.json()).message ?? text['board.connection']);
  return response;
}

function Add({ thread, ticket, close, saved }: { thread: Thread; ticket: string; close: () => void; saved: () => void }) {
  const { data, error } = useRead<Inventory>(files(ticket));
  const [file, choose] = useState<File>();
  const [target, link] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, report] = useState('');
  const key = useRef(crypto.randomUUID());
  const ext = file?.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() as Format | undefined;
  const invalid = file && data && (!ext || !Object.hasOwn(formats, ext) ? text['error.artifactType']
    : !file.size || file.size > data.max_file_bytes ? text['error.artifactSize'] : '');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!data || !file || !ext || invalid || busy) return;
    setBusy(true);
    report('');
    try {
      const bytes = await file.arrayBuffer();
      await transfer(files(ticket), {
        method: 'POST', body: bytes, headers: {
          'Content-Type': formats[ext], 'X-Dotvibe-Format': ext, 'X-Dotvibe-SHA256': await checksum(bytes),
          'If-Match': '"' + data.revision + '"', 'Idempotency-Key': key.current,
          ...(target && { 'X-Dotvibe-Message': target })
        }
      });
      saved();
      close();
    } catch (e) { report((e as Error).message); }
    finally { setBusy(false); }
  }
  return <Dialog close={close} className="attachment-dialog" heading="attachment-add">
    <h2 id="attachment-add">{text['attachment.add']}</h2>
    <form onSubmit={submit}>
      <label>{text['attachment.file']}
        <input data-focus type="file" accept=".txt,.png,.mp4,.pdf" disabled={busy}
          onChange={event => { choose(event.target.files?.[0]); report(''); key.current = crypto.randomUUID(); }}/>
      </label>
      {data && <span className="hint">{format('attachment.limit', { size: size(data.max_file_bytes) })}</span>}
      <label>{text['attachment.target']}
        <select value={target} disabled={busy} onChange={event => {
          link(event.target.value); report(''); key.current = crypto.randomUUID();
        }}>
          <option value="">{text['attachment.new']}</option>
          {thread.messages.map(m => <option value={m.id} key={m.id}>#{m.sequence} · {m.author} · {m.text.slice(0, 76)}</option>)}
        </select>
      </label>
      {data && <div className="attachment-note">
        <strong>{format('count.attachmentDays', { count: data.days })}</strong>
        <p>{text['attachment.privacy']}</p>
      </div>}
      {(error || invalid || notice) && <p role="alert">{error || invalid || notice}</p>}
      <footer>
        <button type="button" className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>
        <button className="primary" type="submit" disabled={!data || !file || !!invalid || busy}>
          <Paperclip size={15}/>{busy ? text['attachment.wait'] : text['attachment.attach']}
        </button>
      </footer>
    </form>
  </Dialog>;
}

export function Attach({ ticket, thread, refresh }: { ticket: string; thread?: Thread; refresh: () => void }) {
  const [open, show] = useState(false);
  return <>
    <button className="attach-file" type="button" title={text['attachment.choose']} aria-label={text['attachment.choose']}
      disabled={!thread} onClick={() => show(true)}>
      <Paperclip size={15}/><span>{text['attachment.choose']}</span>
    </button>
    {open && thread && createPortal(<Add thread={thread} ticket={ticket} close={() => show(false)} saved={refresh}/>, document.body)}
  </>;
}

async function readFile(item: Item, download: boolean, signal?: AbortSignal) {
  const route = 'artifacts/' + item.id + '/content?ticket=' + item.ticket_id + (download ? '&download=1' : '');
  const response = await transfer(route, { signal });
  if (Number(response.headers.get('content-length')) !== item.size_bytes ||
    response.headers.get('x-dotvibe-sha256') !== item.sha256) throw new Error(text['error.artifactDigest']);
  const bytes = await response.arrayBuffer();
  if (await checksum(bytes) !== item.sha256) throw new Error(text['error.artifactDigest']);
  if (Date.now() >= Date.parse(item.expires_at)) throw new Error(text['error.artifactExpired']);
  return bytes;
}

function Preview({ item, ext }: { item: Item; ext: Format }) {
  const [preview, set] = useState('');
  const [notice, report] = useState('');
  const [zoom, resize] = useState(1);
  useEffect(() => {
    if (ext === 'pdf') return;
    const controller = new AbortController();
    let url = '';
    readFile(item, false, controller.signal).then(bytes => {
      if (controller.signal.aborted) return;
      if (ext === 'txt') return set(new TextDecoder().decode(bytes));
      url = URL.createObjectURL(new Blob([bytes], { type: item.media_type }));
      set(url);
    }).catch(e => { if (!controller.signal.aborted) report(e.message); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [item, ext]);
  const unsupported = () => report(text['attachment.playback']);
  if (ext === 'pdf') return <p className="attachment-warning">{text['error.artifactDownload']}</p>;
  if (notice) return <p role="alert">{notice}</p>;
  if (!preview) return <p role="status">{text['attachment.show']}</p>;
  if (ext === 'txt') return <pre>{preview}</pre>;
  if (ext === 'mp4') return <video aria-label={text['attachment.video']} controls playsInline controlsList="nodownload"
    disablePictureInPicture onError={unsupported} src={preview}/>;
  return <div className="attachment-image">
    <div className="attachment-canvas">
      <img alt={text['attachment.image']} onError={unsupported} style={{ width: zoom * 100 + '%' }} src={preview}/>
    </div>
    <div className="attachment-zoom">
      <button aria-label={text['attachment.zoomOut']} disabled={zoom === 1} onClick={() => resize(zoom / 2)}><ZoomOut size={17}/></button>
      <span>{zoom}×</span>
      <button aria-label={text['attachment.zoomIn']} disabled={zoom === 8} onClick={() => resize(zoom * 2)}><ZoomIn size={17}/></button>
    </div>
  </div>;
}

function Details({ item }: { item: Item }) {
  const ext = formatFor(item.media_type)!;
  const [notice, report] = useState('');
  const [busy, pending] = useState(false);
  const [expired, expire] = useState(Date.now() >= Date.parse(item.expires_at));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      const left = Date.parse(item.expires_at) - Date.now();
      if (left <= 0) expire(true);
      else timer = setTimeout(check, Math.min(left, 86400000));
    }
    check();
    return () => clearTimeout(timer);
  }, [item]);
  const state = expired ? 'expired' : item.state;
  const failure = state === 'remote' ? text['error.artifactRemote'] : state === 'expired' ? text['error.artifactExpired']
    : state === 'corrupt' ? text['error.artifactCorrupt'] : text['error.artifactMissing'];
  const Icon = icons[ext];
  async function save() {
    pending(true);
    report('');
    try {
      const bytes = await readFile(item, true);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'attachment-' + item.id.slice(4, 12) + '.' + ext;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { report((error as Error).message); }
    finally { pending(false); }
  }
  return <>
    <div className="attachment-title"><Icon size={18}/><strong>{ext.toUpperCase()}</strong>
      <span>{size(item.size_bytes)}</span><span>{text['attachment.local']}</span>
    </div>
    {state === 'available' ? <Preview item={item} ext={ext}/> : <p role="alert">{failure}</p>}
    <dl className="attachment-info">
      <dt>{text['attachment.id']}</dt><dd><code>{item.id}</code></dd>
      <dt>{text['attachment.expires']}</dt><dd><Deadline at={item.expires_at}/></dd>
      <dt>{text['attachment.worker']}</dt><dd><code>{item.worker_id}</code></dd>
      <dt>{text['attachment.source']}</dt><dd><code>{item.source_revision}</code></dd>
      <dt>{text['attachment.checksum']}</dt><dd><code>{item.sha256}</code></dd>
    </dl>
    {notice && <p role="alert">{notice}</p>}
    {state === 'available' && <footer>
      <span className="hint">{text['attachment.saved']}</span>
      <button type="button" className="primary" onClick={save} disabled={busy}>
        <Download size={15}/>{text['attachment.download']}
      </button>
    </footer>}
  </>;
}

function Inspect({ ticket, id, receipt, decision, close }: {
  ticket: string; id?: string; receipt?: string; decision?: Decision; close: () => void
}) {
  const { data, error } = useRead<Inventory>(files(ticket));
  const item = data?.artifacts.find(a => a.id === id && (decision
    ? a.source_revision === decision.revision && a.message_id === decision.message && a.expires_at === decision.deadline
    : a.linked_by === receipt));
  return <Dialog close={close} className="attachment-dialog" heading="attachment-details">
    <h2 id="attachment-details">{text['attachment.details']}</h2>
    {item ? <Details item={item}/> : error || data ? <p role="alert">{error || text['error.artifactDenied']}</p>
      : <p role="status">{text['attachment.show']}</p>}
  </Dialog>;
}

export function ExpiringFile({ decision }: { decision: Extract<Decision, { kind: 'evidence' }> }) {
  const [open, show] = useState(false);
  const localFile = /^art-[a-f0-9-]{36}$/.test(decision.artifact);
  if (!localFile) return <span>{text['inbox.metadata']}</span>;
  return <>
    <button className="subtle" type="button" onClick={() => show(true)}>
      <Paperclip size={14}/>{text['attachment.expiring']}
    </button>
    {open && createPortal(<Inspect ticket={decision.ticket} id={decision.artifact} decision={decision}
      close={() => show(false)}/>, document.body)}
  </>;
}

export function useInventory(ticket: string, messages: Message[]) {
  const receipts = messages.filter(message => message.kind === 'attachment').length;
  return useRead<Inventory>(receipts ? files(ticket) : undefined, receipts).data;
}

export function FileLink({ message, inventory }: { message: Message; inventory?: Inventory }) {
  const [open, show] = useState(false);
  const item = inventory?.artifacts.find(a => a.id === message.artifacts?.[0] && a.linked_by === message.id);
  const ext = item && formatFor(item.media_type);
  const Icon = ext ? icons[ext] : Paperclip;
  return <>
    <button type="button" className="attachment-link" onClick={() => show(true)}
      aria-label={format('attachment.inspect', { sequence: message.sequence })}>
      <Icon size={18}/>
      <span>{item ? <>{ext?.toUpperCase()} · {size(item.size_bytes)}
        <small>{item.state !== 'available' ? text['attachment.unavailable'] :
          <>{text['attachment.expires']} <Deadline at={item.expires_at}/></>}</small>
      </> : text['attachment.record']}</span>
      <strong>{text['attachment.inspectAction']}</strong>
    </button>
    {open && createPortal(<Inspect ticket={message.ticket} id={message.artifacts?.[0]} receipt={message.id}
      close={() => show(false)}/>, document.body)}
  </>;
}
