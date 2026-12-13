import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, ListChecks, RefreshCw } from 'lucide-react';
import type { evidenceFor } from '../../packages/core/coverage.js';
import type { historicalTest } from '../../packages/core/results.js';
import type { Definition } from '../../packages/core/test-catalog.js';
import { request } from './api.js';
import { text, number, instant } from './language.js';
import { Dialog, label } from './shared.js';
import './coverage.css';

type Matrix = ReturnType<typeof evidenceFor>;
type Check = Matrix['tests'][number];
type Run = ReturnType<typeof historicalTest>;
type Options = { requirement?: string; versions?: (string | null)[] };

export function Procedure({ item }: { item: Run['definition'] }) {
  if (!item) return <p>{text['coverage.missing']}</p>;
  return <section className="procedure">
    <strong>{item.title}</strong>
    <small>{item.file} · {item.revision}</small>
    {item.setup && <><h3>{text['checks.setup']}</h3><p>{item.setup}</p></>}
    {item.source && <><h3>{text['checks.source']}</h3><code>{item.source}</code></>}
    {'missing_source' in item && item.missing_source && <p role="alert">{text['checks.missingSource']}</p>}
    {!!item.steps.length && <><h3>{text['checks.steps']}</h3>
      <ol>{item.steps.map((line, i) => <li key={i}>{line}</li>)}</ol></>}
    {item.expected && <><h3>{text['checks.expected']}</h3><p>{item.expected}</p></>}
    {item.evidence && <><h3>{text['checks.evidence']}</h3><p>{item.evidence}</p></>}
    <h3>{text['checks.requirements']}</h3><code>{item.requirements.join(', ')}</code>
    {!!item.contracts.length && <><h3>{text['checks.contracts']}</h3><code>{item.contracts.join(', ')}</code></>}
  </section>;
}

function Result({ run }: { run: Run }) {
  const prior = 'prior_record' in run;
  return <section className="procedure">
    <strong>{run.result} · {run.run_id}</strong>
    <small>{prior ? text['coverage.recorded'] : text['coverage.finished']} · {instant(run.finished_at_utc ?? run.recorded_at, 'UTC')}</small>
    <small>{[run.actor, ...Object.values(run.environment), run.release].filter(Boolean).join(' · ')}</small>
    <h3>{text['coverage.source']} · {run.source_repository}</h3><code>{run.source_commit}</code>
    <h3>{text['coverage.knowledge']}</h3><code>{run.knowledge_revision}</code>
    {prior && <small>{text['coverage.archived']}</small>}
    <h3>{text['checks.evidence']}</h3>
    {prior ? <code>{run.evidence_ids.join(', ') || text['board.none']}</code> : run.evidence.map(proof =>
      <div key={proof.id}><code>{proof.id}</code>
        <small>{text['coverage.until']} · {instant(proof.expires_at, 'UTC')}</small>
        <code>{proof.sha256}</code></div>)}
    <h3>{text['coverage.tested']}</h3>
    <Procedure item={run.definition}/>
  </section>;
}

function Details({ check }: { check: Check }) {
  const [run, select] = useState('');
  const [result, setResult] = useState<Definition | Run>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setError('');
    setResult(undefined);
    request<Definition | Run>('tests/' + check.id + (run && '?run=' + run))
      .then(data => { if (current) setResult(data); })
      .catch(e => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [check, run]);
  return <div className="check-details">
    <section>
      <button aria-pressed={!run} onClick={() => select('')}>{text['coverage.current']}</button>
      <h3>{text['coverage.history']}</h3>
      {!check.history.length && <small>{text['coverage.not_run']}</small>}
      {check.history.map(entry => <button key={entry.run_id} data-run={entry.run_id} aria-pressed={run === entry.run_id}
        onClick={() => select(entry.run_id)}>
        <span>{entry.result} · {entry.source_commit.slice(0, 10)}</span>
        <small>{entry.run_id}</small>
        <small>{[entry.release, instant(entry.finished_at_utc ?? entry.recorded_at, 'UTC')].filter(Boolean).join(' · ')}</small>
      </button>)}
    </section>
    {error ? <p role="alert">{error}</p> : !result ? <p role="status">{text['coverage.reading']}</p>
      : 'run_id' in result ? <Result run={result}/> : <Procedure item={result}/>}
  </div>;
}

function Test({ check }: { check: Check }) {
  const [open, toggle] = useState(false);
  return <>
    <button data-check={check.id} aria-expanded={open} onClick={() => toggle(!open)}>
      <ChevronRight size={16}/>
      <span><small>{label('coverage', check.kind)} · {check.id}{!check.mandatory && ' · ' + text['coverage.optional']}</small>
        {check.title !== check.id && check.title}</span>
      <span><b data-state={check.status}>{label('coverage', check.status)}</b>
        {check.reasons.map(reason => <small key={reason}>{label('coverage', reason)}</small>)}</span>
    </button>
    {open && <Details check={check}/>}
  </>;
}

function Coverage({ requirement, versions = [], close }: Options & { close: () => void }) {
  const [release, version] = useState('');
  const [historical, remember] = useState<string[]>([]);
  const [spec, filter] = useState('');
  const [search, find] = useState('');
  const [revision, refresh] = useState(0);
  const [matrix, update] = useState<Matrix>();
  const [error, setError] = useState('');
  const [reading, pending] = useState(true);
  useEffect(() => {
    let current = true;
    const params = new URLSearchParams();
    if (requirement) params.set('requirement', requirement);
    if (release) params.set('release', release);
    pending(true);
    setError('');
    request<Matrix>('coverage?' + params).then(data => {
      if (!current) return;
      if (!release) remember(data.tests.flatMap(c => c.history.flatMap(r => r.release ?? [])));
      update(data);
    })
      .catch(e => { if (current) { setError(e.message); update(undefined); } })
      .finally(() => { if (current) pending(false); });
    return () => { current = false; };
  }, [requirement, release, revision]);

  const choices = [...new Set([...versions, ...historical].filter(id => id !== null))];
  const selected = matrix?.specs.find(item => item.id === spec);
  const totals = selected?.summary ?? matrix?.summary;
  const checks = new Map(matrix?.tests.map(test => [test.id, test]));
  const query = search.trim().toLowerCase();
  const rows = matrix?.requirements.filter(rule => (!selected || selected.requirements.includes(rule.id))
    && [rule.title, rule.id, rule.spec, ...rule.tests, ...rule.tests.map(id => checks.get(id)!.title)]
      .some(value => value.toLowerCase().includes(query)));
  return <Dialog close={close} className="coverage" heading="coverage-heading">
    <h2 id="coverage-heading"><ListChecks size={22}/>{text['coverage.title']}</h2>
    <div className="coverage-tools">
      {!requirement && <select aria-label={text['trace.spec']} value={spec} onChange={e => filter(e.target.value)}>
        <option value="">{text['coverage.allSpecs']}</option>
        {matrix?.specs.map(item => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}
      </select>}
      {choices.length > 0 && <select aria-label={text['coverage.release']} value={release}
        onChange={e => { update(undefined); version(e.target.value); }}>
        <option value="">{text['coverage.allVersions']}</option>
        {choices.map(id => <option key={id}>{id}</option>)}
      </select>}
      <button className="subtle" disabled={reading} onClick={() => refresh(v => v + 1)}>
        <RefreshCw size={15}/>{text['coverage.refresh']}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {reading && <p role="status">{text['coverage.reading']}</p>}
    {matrix && totals && rows && <>
      <small>{text['coverage.candidate']} · {matrix.candidate.source_repository} · <code>{matrix.candidate.source_commit}</code></small>
      <dl className="attributes">
        {(['linked', 'covered', 'validated', 'exempt'] as const).map(key =>
          <div key={key}><dt>{label('coverage', key)}</dt><dd data-total={key}>{number(totals[key])} / {number(totals.total)}</dd></div>)}
      </dl>
      {!requirement && <input type="search" aria-label={text['coverage.filter']} placeholder={text['coverage.filter']}
        value={search} onChange={e => find(e.target.value)}/>}
      {rows.some(r => r.blockers.includes('incomplete_history')) && <p role="alert">{text['coverage.incomplete_history']}</p>}
      {!rows.length && <p>{text['coverage.empty']}</p>}
      <section aria-busy={reading}>
        {rows.map(rule => <details key={rule.id} data-rule={rule.id} open={requirement === rule.id}>
          <summary><ChevronRight size={18}/><span><small>{rule.spec} · {rule.id}</small>{rule.title}</span>
            <b data-state={rule.status}>{label('coverage', rule.status)}</b></summary>
          {rule.blockers.includes('no_pass') && <p>{text['coverage.no_pass']}</p>}
          {rule.decision && <p>{rule.decision.actor} · {rule.decision.reason}</p>}
          {rule.tests.map(id => <Test key={id} check={checks.get(id)!}/>)}
        </details>)}
      </section>
    </>}
  </Dialog>;
}

export function CoverageButton(options: Options) {
  const [open, toggle] = useState(false);
  return <>
    <button className="subtle" type="button" onClick={() => toggle(true)}><ListChecks size={16}/>{text['coverage.title']}</button>
    {open && createPortal(<Coverage {...options} close={() => toggle(false)}/>, document.body)}
  </>;
}
