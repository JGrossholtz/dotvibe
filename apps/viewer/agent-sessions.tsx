import { useState } from 'react';
import { GripVertical, Plus, Settings } from 'lucide-react';
import type { AgentView } from '../../packages/core/agent-settings.js';
import { advisory, canAdoptRole, efforts, sessionGroups } from '../../packages/core/agent-options.js';
import { request } from './api.js';
import { format, text } from './language.js';
import { label } from './shared.js';

type Stage = AgentView['stages'][number];
export function AgentSessions({ data, edit, saved }: { data: AgentView; edit: (id: string) => void; saved: (next: AgentView) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const [drag, dragging] = useState<Stage>();
  const [picked, pick] = useState<Stage>();
  const zones = data.profiles.flatMap(profile => sessionGroups(data.stages, profile).map((group, i) => ({
    profile, group, title: format('sessions.name', { number: i + 1 })
  })));
  type Zone = (typeof zones)[number];
  const accepts = (s: Stage, z: Zone) => data.scope === 'project' || !!s.role && (z.profile.allowed_roles.includes(s.role) ||
    canAdoptRole(z.profile, s.role)) &&
    s.id !== 'human_validation' && (s.session_policy !== 'fresh_independent' || z.group === 'default');
  async function change(body: Record<string, unknown>) {
    if (busy || data.conflict) return;
    setBusy(true);
    fail('');
    try { saved(await request<AgentView>('agents', { body, revision: data.revision, id: crypto.randomUUID() })); }
    catch (e) { fail((e as Error).message); }
    finally { setBusy(false); }
  }
  const move = (s: Stage, z?: Zone) => {
    if (z && accepts(s, z)) {
      pick(undefined);
      if (s.agent_id !== z.profile.id || (s.session_group ?? 'default') !== z.group) {
        void change({ stage: s.id, agent: z.profile.id, group: z.group });
      }
    }
  };
  return <section className="sessions" aria-busy={busy}>
    {error && <p role="alert">{error}</p>}
    {data.profiles.map(p => <section key={p.id} className="session-agent" aria-label={p.name}>
      <header><h3>{p.name}</h3><span>{p.runner && label('runner', p.runner)} {p.model && ' · ' + p.model}</span></header>
      {zones.filter(z => z.profile.id === p.id).map(z => {
        const stages = data.stages.filter(s => s.agent_id === p.id && (s.session_group ?? 'default') === z.group);
        return <div key={z.group} role="group" aria-label={z.title} className={'session-zone' + (drag && accepts(drag, z) ? ' available' : '')}
          onDragOver={e => { if (drag && accepts(drag, z) && !busy) e.preventDefault(); }}
          onDrop={e => { e.preventDefault(); if (drag && !busy) move(drag, z); dragging(undefined); }}>
          <h4>{z.title}</h4>
          {picked && accepts(picked, z) && <button className="subtle" onClick={() => move(picked, z)}>{text['sessions.place']}</button>}
          {!stages.length && <small>{text[data.scope === 'project' ? 'sessions.dropAny' : 'sessions.drop']}</small>}
          {stages.map(s => {
            const movable = !busy && !data.conflict && (data.scope === 'project' || s.id !== 'human_validation');
            const name = label('stage', s.id);
            const levels = p.runner === 'codex' || p.runner === 'claude' ? efforts[p.runner] : [];
            return <div key={s.id} data-stage={s.id} className="session-step" draggable={movable}
              onDragStart={e => { pick(undefined); dragging(s); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); }}
              onDragEnd={() => dragging(undefined)}>
              <div>{movable && <button className="drag-handle" draggable type="button" aria-label={format('sessions.pick', { stage: name })}
                  aria-pressed={picked?.id === s.id} onClick={() => pick(picked?.id === s.id ? undefined : s)}><GripVertical size={15} aria-hidden="true"/></button>}
                <button className="subtle" disabled={busy} aria-label={format('agent.configure', { stage: name })} onClick={() => edit(s.id)}>
                  {name}<Settings size={13}/>
                </button>
              </div>
              <label>{text['agent.effort']}<select disabled={busy || data.conflict || !levels.length} value={s.effort ?? 'default'}
                onChange={e => void change({ stage: s.id, effort: e.target.value })}>
                <option value="default">{text['sessions.inherit']}{p.effort && ' · ' + label('effort', p.effort)}</option>
                {levels.map(l => <option value={l} key={l}>{label('effort', l)}</option>)}
              </select></label>
              {advisory(s) && <small>{text['agent.adviceOnly']}</small>}
              {s.id === 'human_validation' && <small>{text['sessions.guide']}</small>}
              {s.session_policy === 'fresh_independent' && <small>{text['sessions.independent']}</small>}
              {s.session_policy === 'fresh' && <small>{text['sessions.fresh']}</small>}
            </div>;
          })}
        </div>;
      })}
      {(data.scope === 'project' || !p.read_only) && <button className="subtle" disabled={busy || data.conflict} onClick={() => change({ agent: p.id, add_session: true })}>
        <Plus size={14}/>{text['sessions.new']}</button>}
    </section>)}
    <details className="session-passive"><summary>{text['sessions.passive']}</summary>
      {data.stages.filter(s => !s.agent_id).map(s => {
        const name = label('stage', s.id);
        const movable = data.scope === 'project' && !busy && !data.conflict;
        return <span key={s.id} className="unassigned-step" draggable={movable}
          onDragStart={e => { pick(undefined); dragging(s); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); }}
          onDragEnd={() => dragging(undefined)}>
          {movable && <button className="drag-handle" type="button" aria-label={format('sessions.pick', { stage: name })}
            aria-pressed={picked?.id === s.id} onClick={() => pick(picked?.id === s.id ? undefined : s)}><GripVertical size={15}/></button>}
          <button disabled={busy} className="subtle" aria-label={format('agent.configure', { stage: name })} onClick={() => edit(s.id)}>{name}</button>
        </span>;
      })}
    </details>
  </section>;
}
