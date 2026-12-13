import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BadgeCheck, Bot, CircleCheck, CircleSlash, Hand, Hourglass, Maximize, Minus, Plus, Play, Sparkles, Terminal } from 'lucide-react';
import type { Graph, GraphStage, Position } from '../../packages/core/workflow-graph.js';
import { text, number } from './language.js';
import { label } from './shared.js';
import { height, paths, width, type Exit } from './graph-layout.js';

export const title = (s: GraphStage) => s.name ?? label('stage', s.id);
export const mode = (s: GraphStage) => s.terminal ? 'terminal' : s.mode!;
const arrow = (key: string) => {
  switch (key) {
    case 'ArrowUp': return [0, -1] as const;
    case 'ArrowDown': return [0, 1] as const;
    case 'ArrowRight': return [1, 0] as const;
    case 'ArrowLeft': return [-1, 0] as const;
  }
};
const limit = (v: number) => Math.max(-99999, Math.min(99999, Math.round(v)));
type Props = {
  graph: Graph; frozen: boolean; selected: string; selectedExit?: string; choosing: boolean;
  pick(id: string): void; connect(from: string, to?: string): void; edit(edge: Exit): void; move(id: string, point: Position): void;
};
type Drag = { x: number; y: number; id?: string; wire?: string; origin: Position; pointer: number };

export function Canvas({ graph, frozen, selected, selectedExit, choosing, pick, connect, edit, move }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [line, draw] = useState<string>();
  const [offset, shift] = useState<Position>([0, 0]);
  const [scale, zoom] = useState(1);
  const [moved, preview] = useState<{ id: string; point: Position }>();
  const layout = moved ? { ...graph.layout, [moved.id]: moved.point } : graph.layout;
  const lines = paths({ ...graph, layout });

  function fit(initial = false) {
    const area = box.current!;
    const xs = Object.values(layout).map(p => p[0]), ys = Object.values(layout).map(p => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.max(...xs) - left + width, h = Math.max(...ys) - top + height;
    const k = Math.max(initial ? 0.72 : 0.1, Math.min(1.25, (area.clientWidth - 64) / w, (area.clientHeight - 98) / h));
    zoom(k);
    shift([Math.max(28, (area.clientWidth - w * k) / 2) - left * k, Math.max(24, (area.clientHeight - 48 - h * k) / 2) - top * k]);
  }
  useLayoutEffect(() => {
    // The parent dialog opens after its children mount. Measure only a visible canvas.
    const element = box.current!;
    const size = new ResizeObserver(() => {
      if (element.clientWidth && element.clientHeight) {
        fit(true);
        size.disconnect();
      }
    });
    size.observe(element);
    return () => size.disconnect();
  }, []);
  function adjust(factor: number) {
    const k = Math.min(2, Math.max(0.1, scale * factor));
    const x = box.current!.clientWidth / 2, y = box.current!.clientHeight / 2;
    shift([x + (offset[0] - x) * k / scale, y + (offset[1] - y) * k / scale]);
    zoom(k);
  }
  function reveal(point: Position) {
    const area = box.current!;
    if (!area.clientWidth || !area.clientHeight) return;
    const [x, y] = offset, a = x + point[0] * scale, b = y + point[1] * scale;
    const dx = a < 12 ? 12 - a : Math.min(0, area.clientWidth - 12 - a - width * scale);
    const dy = b < 12 ? 12 - b : Math.min(0, area.clientHeight - 58 - b - height * scale);
    if (dx || dy) shift([x + dx, y + dy]);
  }
  useLayoutEffect(() => { if (!choosing) reveal(layout[selected]!); }, [selected]);
  function key(e: KeyboardEvent<HTMLDivElement>) {
    // Shift+Tab reaches the canvas itself just before the editor toolbar.
    // Restore the selection after tabbing past other cards without changing zoom.
    if (e.key === 'Tab' && e.shiftKey && e.target === e.currentTarget && !choosing) reveal(layout[selected]!);
    const direction = arrow(e.key);
    if (direction) {
      const id = (e.target as HTMLElement).dataset.node;
      if (id && !choosing) {
        const [x, y] = layout[id]!, step = e.shiftKey ? 64 : 16;
        const point: Position = [limit(x + step * direction[0]), limit(y + step * direction[1])];
        move(id, point);
        reveal(point);
      } else shift([offset[0] - direction[0] * 64, offset[1] - direction[1] * 64]);
    } else if (e.key === '+' || e.key === '=') adjust(1.2);
    else if (e.key === '-') adjust(1 / 1.2);
    else if (e.key === '0') fit();
    else return;
    e.preventDefault();
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0 || !e.isPrimary) return;
    const target = e.target as Element;
    const card = target.closest<HTMLButtonElement>('button');
    const id = card?.dataset.node;
    const wire = card?.dataset.wire;
    if ((card && ((!id && !wire) || choosing)) || target.closest('.wire-hit')) return;
    const origin = id ? graph.layout[id]! : offset;
    drag.current = { id, wire, origin, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    (wire ? e.currentTarget : card ?? e.currentTarget).setPointerCapture(e.pointerId);
  }
  function motion(e: PointerEvent<HTMLDivElement>, finished: boolean) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (finished) { drag.current = null; preview(undefined); }
    if (d.wire) {
      if (finished) {
        draw(undefined);
        const destination = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-stage]')?.dataset.stage;
        if (Math.hypot(dx, dy) < 5) connect(d.wire);
        else if (destination) connect(d.wire, destination);
      } else {
        const [x, y] = graph.layout[d.wire]!;
        const box = e.currentTarget.getBoundingClientRect();
        draw('M' + (x + width - 20) + ' ' + (y + height - 23) + 'L' + (e.clientX - box.left - offset[0]) / scale
          + ' ' + (e.clientY - box.top - offset[1]) / scale);
      }
    } else if (!d.id) shift([d.origin[0] + dx, d.origin[1] + dy]);
    else {
      const point: Position = [limit(d.origin[0] + dx / scale), limit(d.origin[1] + dy / scale)];
      if (!finished) preview({ id: d.id, point });
      else if (dx || dy) move(d.id, point);
    }
  }

  return <div className="graph-area">
    <div ref={box} className={'graph-window' + (choosing ? ' choosing' : '')} role="group" tabIndex={0}
      aria-label={text['graph.canvas']} aria-describedby="canvas-help" onKeyDown={key}
      onPointerDown={start} onPointerMove={e => motion(e, false)} onPointerUp={e => motion(e, true)}
      onPointerCancel={() => { drag.current = null; preview(undefined); draw(undefined); }}>
      <div className="graph-world" inert={frozen} style={{ transform: 'translate(' + offset[0] + 'px,' + offset[1] + 'px) scale(' + scale + ')' }}>
        <svg className="wires" aria-hidden="true">
          <defs><marker id="wf-tip" markerWidth="8" markerHeight="8" refX="8" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0 L8,4 L0,8 Z" fill="#487066"/>
          </marker></defs>
          {lines.map(edge => <g key={edge.from + ':' + edge.outcome}>
            <path d={edge.path} fill="none" stroke={edge.from === selected ? '#08785a' : '#879e98'} markerEnd="url(#wf-tip)"/>
            <path d={edge.path} className="wire-hit" onClick={() => edit(edge)}/>
          </g>)}
        </svg>
        {line && <svg className="wires graph-wire-preview" aria-hidden="true">
          <path d={line} fill="none" stroke="#086c57" strokeWidth="2" strokeDasharray="6 4" markerEnd="url(#wf-tip)"/>
        </svg>}
        {graph.stages.map(s => {
          const [left, top] = layout[s.id]!, kind = mode(s);
          const Icon = kind === 'action' ? Terminal : kind === 'gate' ? BadgeCheck : kind === 'autonomous' ? Bot
            : kind === 'assisted' ? Sparkles : kind === 'event' ? Hourglass : !s.terminal ? Hand :
              s.resolution === 'abandoned' ? CircleSlash : CircleCheck;
          return <div key={s.id} data-stage={s.id} className={'graph-node kind-' + (s.resolution ?? kind)} style={{ left, top, width, height }}>
            <button type="button" className="graph-card" data-node={s.id} aria-pressed={s.id === selected}
              aria-label={text['settings.stage'] + ' ' + title(s) + ' · ' + s.id} title={title(s) + ' · ' + s.id}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) reveal([left, top]); }} onClick={() => pick(s.id)}>
              <span className="graph-type"><Icon size={15}/>{s.resolution ? text[s.resolution === 'abandoned'
                ? 'graph.abandoned' : 'graph.completed'] : label('mode', kind)}
                {graph.start === s.id && <b><Play size={11}/>{text['graph.start']}</b>}</span>
              <strong>{title(s)}</strong>
            </button>
            {!frozen && !s.terminal && <button className="graph-plus" type="button" data-wire={s.id} aria-label={text['graph.connect'] + ' ' + s.id}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) reveal([left, top]); }} onClick={() => connect(s.id)}><Plus size={16}/></button>}
          </div>;
        })}
        {lines.map(edge => <button key={edge.from + ':' + edge.outcome} type="button"
          className="edge-label" style={{ left: edge.label[0], top: edge.label[1] }}
          aria-label={text['graph.editExit'] + ' ' + edge.from + ' · ' + edge.outcome + ' → ' + edge.to}
          aria-pressed={selected === edge.from && edge.outcome === selectedExit}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) reveal([edge.label[0] - width / 2, edge.label[1] - height / 2]); }}
          title={edge.outcome} onClick={() => edit(edge)}>{edge.outcome}</button>)}
      </div>
    </div>
    <div className="graph-tools">
      <button type="button" aria-label={text['graph.zoomOut']} onClick={() => adjust(1 / 1.2)}><Minus size={16}/></button>
      <span>{number(Math.round(scale * 100))}%</span>
      <button type="button" aria-label={text['graph.zoomIn']} onClick={() => adjust(1.2)}><Plus size={16}/></button>
      <button type="button" aria-label={text['graph.fit']} onClick={() => fit()}><Maximize size={16}/></button>
    </div>
    <span id="canvas-help" className="graph-help">{text[frozen ? 'walk.panHint' : 'graph.panHint']}</span>
  </div>;
}
