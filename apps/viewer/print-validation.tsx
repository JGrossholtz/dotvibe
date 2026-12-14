import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, Download, MessageCircle, Play, RotateCcw, Undo2, ZoomIn } from 'lucide-react';
import type { Example, Page, Trial } from '../../packages/core/print/example.js';
import type { Showcase } from '../../packages/core/print/validation.js';
import type { PrintView } from '../../packages/core/print/worker.js';
import { request } from './api.js';
import { format, instant, number, text } from './language.js';
import { Dialog } from './shared.js';
import './print-validation.css';

type Props = {
  view: PrintView; route: string; busy: boolean; unsent: boolean; ask: () => void;
  send: (action: string, fields?: Record<string, unknown>) => Promise<boolean>;
};
type Side = 'before' | 'after';
const title = (side: Side) => text[side === 'before' ? 'validation.previous' : 'validation.proposed'];
const area = (page: Page) => format('validation.unit', { width: page.innerWidth, height: page.innerHeight });
const settings = (page: Page) => page.size + ' · ' + number(page.margin) + ' mm';

function Output({ page, svg, side, failed }: {
  page: Page; svg: string; side?: Side; failed?: () => void;
}) {
  const img = useRef<HTMLImageElement>(null);
  const [problem, warn] = useState('');
  const [zoom, enlarge] = useState(false);
  const caption = settings(page);
  const name = (side ? title(side) + ' · ' : '') + caption;
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const zoomLabel = text[side === 'before' ? 'validation.zoomBefore' : side === 'after' ? 'validation.zoomAfter' : 'validation.zoomSample'];
  const label = svg.match(/<title>([^<]+)<\/title>/)?.[1];
  async function save() {
    try {
      const image = img.current!;
      await image.decode();
      const canvas = document.createElement('canvas');
      const scale = 1500 / Math.max(page.width, page.height);
      canvas.width = Math.round(page.width * scale);
      canvas.height = Math.round(page.height * scale);
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = 'white';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      const link = document.createElement('a');
      link.download = 'print-' + side + '.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch { warn(text['validation.saveFailed']); }
  }
  return <figure className={'validation-output ' + (side ?? 'sample')}>
    {side && <header><strong>{title(side)}</strong>
      <button className="icon" aria-label={text[side === 'before' ? 'validation.saveBefore' : 'validation.saveAfter']}
        title={text[side === 'before' ? 'validation.saveBefore' : 'validation.saveAfter']} onClick={save}><Download size={16}/></button>
    </header>}
    <button className="validation-image" aria-label={zoomLabel} title={zoomLabel} aria-haspopup="dialog" onClick={() => enlarge(true)}>
      <img ref={img} alt={name + ' · ' + area(page)} src={src}
        style={{ aspectRatio: page.width + ' / ' + page.height, height: Math.min(100, page.height / 2.97) + '%' }}
        onError={() => { warn(text['validation.cannotShow']); failed?.(); }}/>
      <ZoomIn size={15}/>
    </button>
    {zoom && <Dialog className="print-inspection validation-zoom" heading="picture-heading" close={() => enlarge(false)}>
      <h2 id="picture-heading">{name}</h2>
      <img src={src} alt={name + ' · ' + area(page)}/>
    </Dialog>}
    <figcaption><strong>{caption}</strong>
      <span>{text['lab.area']} · {area(page)}</span>{label && <span>{label}</span>}
    </figcaption>
    {problem && <small role="alert">{problem}</small>}
  </figure>;
}

function Guide({ show }: { show: Showcase }) {
  return <div className="validation-guide">
    <strong>{text['validation.how']}</strong>
    <ol>{show.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
  </div>;
}

function TryExample({ view, route, show, back }: Pick<Props, 'view' | 'route'> & { show: Showcase; back: () => void }) {
  const [size, margin, option] = show.example;
  const [paper, choose] = useState(size ?? '');
  const [value, change] = useState(margin == null ? '' : String(margin));
  const [include, toggle] = useState(option != null);
  const [extra, setExtra] = useState(String(option ?? ''));
  const [sample, display] = useState<Trial>();
  const [pending, wait] = useState(false);
  const [error, fail] = useState('');
  const top = useRef<HTMLButtonElement>(null);

  async function run(args: Example) {
    display(undefined);
    fail('');
    wait(true);
    try {
      const result = await request<Trial>(route, { body: { action: 'tryPrint', args }, revision: view.revision, id: crypto.randomUUID() });
      if (result.head !== show.head) throw new Error(text['validation.changed']);
      display(result);
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  function reset() {
    choose(size ?? '');
    change(margin == null ? '' : String(margin));
    toggle(option != null);
    setExtra(String(option ?? ''));
    void run(show.example);
  }
  useLayoutEffect(() => {
    top.current?.focus();
    void run(show.example);
  }, []);
  const optional = !include ? null : typeof option === 'number' ? Number(extra) : typeof option === 'boolean' ? extra === 'true' : extra;
  return <div className="print-stack validation">
    <div className="print-line"><button className="subtle" ref={top} onClick={back}><ArrowLeft size={16}/>{text['validation.back']}</button>
      <strong>{text['validation.trial']}</strong></div>
    <div className="validation-test">
      <form className="print-stack" onSubmit={event => {
        event.preventDefault();
        void run([paper || null, value ? Number(value) : null, optional]);
      }} onChange={() => { display(undefined); fail(''); }}>
        <p>{text['validation.scope']}</p>
        <fieldset disabled={pending}>
          <label>{text['validation.size']}
            <select aria-label={text['validation.size']} value={paper} onChange={event => choose(event.target.value)}>
              <option value="">{text['validation.choose']}</option>
              {Object.keys(view.dimensions).map(item => <option key={item}>{item}</option>)}
            </select></label>
          <label>{text['validation.margin']}
            <input type="number" step="any" min={-10000} max={10000} value={value}
              placeholder={text['validation.choose']} onChange={event => change(event.target.value)}/></label>
          {option != null && <>
            <label className="print-line"><input type="checkbox" checked={include}
              onChange={event => toggle(event.target.checked)}/>{text['validation.include']}</label>
            {include && <label>{text['validation.option']}
              {typeof option === 'boolean' ? <select aria-label={text['validation.option']} value={extra} onChange={event => setExtra(event.target.value)}>
                <option value="true">{text['validation.on']}</option><option value="false">{text['validation.off']}</option>
              </select> : <input type={typeof option === 'number' ? 'number' : 'text'} step="any" maxLength={160}
                required={typeof option === 'number'} value={extra} onChange={event => setExtra(event.target.value)}/>}</label>}
          </>}
          <div className="print-line">
            <button type="submit" className="primary"><Play size={15}/>{text['validation.run']}</button>
            <button type="button" className="subtle" onClick={reset}><RotateCcw size={15}/>{text['validation.saved']}</button>
          </div>
        </fieldset>
      </form>
      <section role="status" aria-busy={pending}>
        {pending && <p>{text['validation.running']}</p>}
        {error && <p role="alert">{error}</p>}
        {sample && (sample.rejected ? <p className="print-hint">{text['validation.rejected']}</p>
          : <Output page={sample.page} svg={sample.svg}/>)}
      </section>
    </div>
    <Guide show={show}/>
  </div>;
}

export function Validation({ view, route, busy, unsent, ask, send }: Props) {
  const [trial, setTrial] = useState(false);
  const [returning, revise] = useState(false);
  const [reason, write] = useState('');
  const [broken, invalid] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const tryButton = useRef<HTMLButtonElement>(null);
  const comeback = useRef(false);
  useLayoutEffect(() => {
    if (returning) field.current?.focus();
    else if (!trial && comeback.current) tryButton.current?.focus();
    comeback.current = true;
  }, [returning, trial]);
  const show = view.run?.showcase;
  const images = view.demonstration;
  const active = view.stage === 'human_validation';
  if (!show || !images) return null;
  if (trial) return <TryExample view={view} route={route} show={show} back={() => setTrial(false)}/>;
  const blocked = 'blocked' in images;
  return <div className="print-stack validation">
    <p>{show.summary}</p>
    {blocked ? <div className="print-line"><p role="alert">{images.blocked}</p>
      {active && <button className="subtle" disabled={busy} onClick={() => send('recapture')}>
        <RotateCcw size={16}/>{text['validation.retake']}</button>}</div> :
      <div className="validation-pair">{(['before', 'after'] as const).map(side =>
        <Output key={side} page={show[side].page} svg={images[side]} side={side} failed={() => invalid(true)}/>)}</div>}
    {show.before.defaults && <small>{text['validation.beforeDefault']}</small>}
    <p>{show.expected}</p>
    <Guide show={show}/>
    {active && !returning && <div className="print-line">
      <button ref={tryButton} className="subtle" disabled={busy} onClick={() => setTrial(true)}>
        <Play size={16}/>{text['validation.try']}</button>
      <button className="subtle" disabled={unsent} onClick={ask}><MessageCircle size={16}/>{text['validation.ask']}</button>
    </div>}
    <details>
      <summary>{text['validation.info']}</summary>
      <small>{format('validation.retained', { date: instant(show.after.expires_at, Intl.DateTimeFormat().resolvedOptions().timeZone) })}</small>
      {(['before', 'after'] as const).map(side => <div key={side}>
        <strong>{title(side)}</strong> · {number(show[side].size_bytes)} B · <code>{show[side].id}</code>
        <div>Git · <code>{show[side].source_revision}</code></div>
        <div>SHA-256 · <code>{show[side].sha256}</code></div>
      </div>)}
    </details>
    {active && (returning ? <div className="print-stack validation-return">
      <label>{text['validation.reason']}<textarea rows={3} ref={field} maxLength={1000} value={reason}
        onChange={event => write(event.target.value)}/></label>
      <small>{text['validation.retest']}</small>
      {!view.live && <small>{text['validation.offlineLimit']}</small>}
      <div className="print-line">
        <button className="subtle" onClick={() => revise(false)}>{text['board.cancel']}</button>
        <button className="primary" disabled={busy || unsent || !reason.trim()}
          onClick={() => send('returnToDev', { text: reason })}>{text['validation.revise']}</button></div>
    </div> : <div className="print-approval">
      <small>{text[unsent ? 'lab.unsent' : 'validation.effect']}</small>
      <button className="subtle" disabled={busy || unsent} onClick={() => revise(true)}>
        <Undo2 size={16}/>{text['validation.return']}</button>
      <button className="primary" disabled={busy || unsent || blocked || broken} onClick={() => send('validate')}>
        <CheckCheck size={17}/>{text['validation.accept']}</button>
    </div>)}
  </div>;
}
