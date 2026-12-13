import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Graph } from '../../packages/core/workflow-graph.js';
import { exitIssues, graphIssues, simulate } from '../../packages/core/graph-routes.js';
import { title } from './graph-canvas.js';
import { step } from './graph-inspector.js';
import { number, text } from './language.js';

type Panel = { graph: Graph; close(): void };
type Check = Panel & { apply(graph: Graph): void; pending(): void; select(id: string): void };

export function CheckDraft({ graph, select, apply, pending, close }: Check) {
  const [visits, count] = useState(String(graph.retry_policy?.max_attempts_per_stage ?? ''));
  const [total, limit] = useState(String(graph.retry_policy?.max_total_transitions ?? ''));
  const issues = graphIssues(graph);
  const exits = exitIssues(graph);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  return <section className="graph-check" aria-label={text['walk.check']}>
    <h3 tabIndex={-1} ref={heading}>{text['walk.check']}</h3>
    {!issues.length ? <p className="graph-ok">{text['walk.valid']}</p> :
      <ul>{issues.map(({ code, stage, outcome }, i) => <li key={i}>
        {stage && <button className="subtle" onClick={() => select(stage)}>{stage}</button>}
        <span>{text[`route.${code}`]}</span>{outcome && <code>{outcome}</code>}
      </li>)}</ul>}
    {exits.length > 0 && <section aria-label={text['walk.exits']}>
      <h4>{text['walk.exits']}</h4>
      <ul>{exits.map(({ code, stage, outcome }) => <li key={stage + ':' + outcome}>
        <button className="subtle" onClick={() => select(stage)}>{stage}</button>
        <span>{text[`route.${code}`]}</span><code>{outcome}</code>
      </li>)}</ul>
    </section>}
    <p className="hint">{text['walk.separate']}</p>
    <form onChange={pending} onSubmit={e => {
      e.preventDefault();
      apply({ ...graph, retry_policy: { max_attempts_per_stage: Number(visits), max_total_transitions: Number(total) } });
    }}>
      <label>{text['walk.visits']}<input type="number" min={1} max={Number.MAX_SAFE_INTEGER} required
        value={visits} onChange={e => count(e.target.value)}/></label>
      <label>{text['walk.total']}<input type="number" min={1} max={Number.MAX_SAFE_INTEGER} required
        value={total} onChange={e => limit(e.target.value)}/></label>
      <button className="primary" type="submit">{text['walk.apply']}</button>
    </form>
    <button className="subtle" onClick={close}>{text['walk.back']}</button>
  </section>;
}

type Simulation = Panel & { choices: string[]; choose(outcomes: string[]): void; walk: ReturnType<typeof simulate> };

export function Rehearsal({ graph, close, choices, choose, walk }: Simulation) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus(); }, [choices]);
  const { history, state, blocked } = walk;
  const current = history.at(-1)!;
  const stage = step(graph, current.stage);
  const name = (id: string) => title(step(graph, id));
  const stop = state === 'abandoned' ? text['graph.abandoned'] : state === 'completed' ? text['graph.completed']
    : state === 'visitLimit' ? text['walk.visitLimit'] : state === 'transitionLimit' ? text['walk.transitionLimit'] : '';
  return <section className="graph-simulation" aria-label={text['walk.title']}>
    <div className="graph-current" aria-live="polite">
      <small>{text['walk.title']}</small>
      <h3 tabIndex={-1} ref={heading}>{title(stage)}</h3>
      <div><span>{text['walk.visit']} {number(current.visit)}</span>
        <span>{text['walk.moves']} {number(history.length - 1)} / {number(graph.retry_policy!.max_total_transitions)}</span></div>
      {stop && <strong className={state === 'completed' ? 'finished' : ''}>{stop}</strong>}
      {blocked && <p>{text['walk.blocked']} {name(blocked)}</p>}
    </div>
    {state === 'open' && <div className="graph-choices">
      {Object.entries(stage.transitions!).map(([outcome, to]) =>
        <button className="subtle" type="button" key={outcome} aria-label={text['walk.choose'] + ' ' + outcome}
          onClick={() => choose([...choices, outcome])}>
          <b>{outcome}</b><ArrowRight size={14}/><span>{name(to)}</span>
        </button>)}
    </div>}
    <p className="hint">{text['walk.inert']}</p>
    <div className="graph-buttons">
      <button type="button" className="subtle" onClick={() => choose([])}>{text['walk.restart']}</button>
      <button type="button" className="subtle" onClick={close}>{text['walk.back']}</button>
    </div>
    <h3>{text['walk.history']}</h3>
    <ol>{history.map(({ stage, visit, outcome }, i) => <li key={i} aria-current={i === history.length - 1 ? 'step' : undefined}>
      {name(stage)} · {number(visit)}{outcome && <code>{outcome}</code>}
    </li>)}</ol>
  </section>;
}
