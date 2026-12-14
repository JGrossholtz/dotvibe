import { useState } from 'react';
import type { Backlog } from '../../packages/core/backlog.js';
import type { EpicChild } from '../../packages/core/epic-plans.js';
import { epicColor, epicColors, type EpicColor } from '../../packages/core/epic-colors.js';
import { standardTypes } from '../../packages/core/ticket-types.js';
import { format, number, text } from './language.js';
import { label } from './shared.js';
import { useRead } from './use-read.js';

export function EpicOutline({ children: plan }: { children: EpicChild[] }) {
  const titles = new Map(plan.map(child => [child.key, child.title]));
  return <section className="epic-outline" aria-label={text['epic.proposedTickets']}>
    <strong>{text['epic.proposedTickets']}</strong>
    <ol>{plan.map(child => <li key={child.key}>
      <strong>{child.title}</strong>
      <p>{child.goal}</p>
      {!!child.depends_on.length && <small>{format('epic.dependsOn', {
        tickets: child.depends_on.map(key => titles.get(key) ?? key).join(', ')
      })}</small>}
    </li>)}</ol>
  </section>;
}

export function EpicPlanForm({ id, proposal, target, busy, approve, cancel }: {
  proposal: { summary?: string; children: EpicChild[] };
  id: string; target: string | null; busy: boolean; approve: (children: EpicChild[], color: EpicColor) => void; cancel: () => void;
}) {
  const [color, chooseColor] = useState(() => epicColor(id));
  const versions = useRead<Backlog>('backlog');
  const [children, edit] = useState(proposal.children.map(child => ({
    ...child, target_version: child.target_version === undefined ? target : child.target_version
  })));
  const field = (i: number, name: string) => format('epic.childField', { number: number(i + 1), field: name });
  function update(key: string, value: Partial<EpicChild>) {
    edit(list => list.map(child => child.key === key ? { ...child, ...value } : child));
  }
  return <form className="print-stack" onSubmit={event => { event.preventDefault(); approve(children, color); }}>
    {proposal.summary && <p>{proposal.summary}</p>}
    <p>{text['epic.intro']}</p>
    <label>{text['epic.color']}<select className="epic-color" data-epic-color={color} value={color} disabled={busy}
      onChange={event => chooseColor(epicColors.find(item => item === event.target.value) ?? color)}>
      {epicColors.map(item => <option key={item} value={item}>{label('epic.color', item)}</option>)}
    </select></label>
    {versions.error && <p role="alert">{versions.error}</p>}
    {children.map((child, i) => <fieldset key={child.key} disabled={busy} className="print-stack epic-fields">
      <legend>{format('epic.child', { number: number(i + 1) })} · <code>{child.key}</code></legend>
      <label>{text['board.title']}<input aria-label={field(i, text['epic.title'])} value={child.title} maxLength={160} required
        onChange={event => update(child.key, { title: event.target.value })}/></label>
      <label>{text['epic.goal']}<textarea aria-label={field(i, text['epic.goal'])} value={child.goal} maxLength={1000} rows={2} required
        onChange={event => update(child.key, { goal: event.target.value })}/></label>
      <label>{text['epic.acceptance']}<textarea aria-label={field(i, text['epic.acceptance'])} value={child.acceptance} maxLength={1200} rows={2} required
        onChange={event => update(child.key, { acceptance: event.target.value })}/></label>
      <div className="pair">
        <label>{text['board.type']}<select aria-label={field(i, text['board.type'])} value={child.type}
          onChange={event => update(child.key, { type: event.target.value })}>
          {standardTypes.map(type => <option value={type} key={type}>{label('type', type)}</option>)}
        </select></label>
        <label>{text['board.version']}<select aria-label={field(i, text['board.version'])} value={child.target_version ?? ''}
          onChange={event => update(child.key, { target_version: event.target.value || null })}>
          <option value="">{text['plan.unscheduled']}</option>
          {child.target_version && !versions.data?.groups.some(group => group.id === child.target_version) &&
            <option value={child.target_version}>{child.target_version}</option>}
          {versions.data?.groups.filter(group => group.id).map(group =>
            <option key={group.id} value={group.id!} disabled={!group.version || group.version.frozen}>
              {group.version?.name ?? group.id}
            </option>)}
        </select></label>
      </div>
      <label>{text['epic.dependencies']}<input aria-label={field(i, text['epic.dependencies'])}
        defaultValue={child.depends_on.join(', ')}
        onChange={event => update(child.key, { depends_on: event.target.value.split(',').map(ref => ref.trim()).filter(Boolean) })}/></label>
    </fieldset>)}
    <footer>
      <button type="button" className="subtle" disabled={busy} onClick={cancel}>{text['board.cancel']}</button>
      <button className="primary" disabled={busy}>{text['epic.approve']}</button>
    </footer>
  </form>;
}
