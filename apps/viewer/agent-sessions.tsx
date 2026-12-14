import { useState } from 'react';
import { GripVertical, Plus, Settings } from 'lucide-react';
import type { AgentView } from '../../packages/core/agent-settings.js';
import { efforts, sessionGroups } from '../../packages/core/agent-options.js';
import { request } from './api.js';
import { format, text } from './language.js';
import { label } from './shared.js';

type Stage = AgentView['stages'][number];
export function AgentSessions({ data, edit, saved }: { data: AgentView; edit: (id: string) => void; saved: (next: AgentView) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const [drag, dragging] = useState<Stage>();
  const zones = data.profiles.flatMap(profile => sessionGroups(data.stages, profile).map((group, i) => ({
    profile, group, title: format('sessions.name', { number: i + 1 }), value: profile.id + ':' + group
  })));
  type Zone = (typeof zones)[number];
  const accepts = (s: Stage, z: Zone) => !!s.role && z.profile.allowed_roles.includes(s.role) &&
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
    if (z && accepts(s, z)) void change({ stage: s.id, agent: z.profile.id, group: z.group });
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
          {!stages.length && <small>{text['sessions.drop']}</small>}
          {stages.map(s => {
            const movable = !busy && !data.conflict && s.id !== 'human_validation';
            const name = label('stage', s.id);
            const levels = p.runner === 'codex' || p.runner === 'claude' ? efforts[p.runner] : [];
            return <div key={s.id} data-stage={s.id} className="session-step" draggable={movable}
              onDragStart={e => { dragging(s); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); }}
              onDragEnd={() => dragging(undefined)}>
              <div>{movable && <span className="drag-handle" draggable><GripVertical size={15} aria-hidden="true"/></span>}
                <button className="subtle" disabled={busy} aria-label={format('agent.configure', { stage: name })} onClick={() => edit(s.id)}>
                  {name}<Settings size={13}/>
                </button>
              </div>
              <label>{text['agent.effort']}<select disabled={busy || data.conflict || !levels.length} value={s.effort ?? 'default'}
                onChange={e => void change({ stage: s.id, effort: e.target.value })}>
                <option value="default">{text['sessions.inherit']}{p.effort && ' · ' + label('effort', p.effort)}</option>
                {levels.map(l => <option value={l} key={l}>{label('effort', l)}</option>)}
              </select></label>
              {s.id === 'human_validation' ? <small>{text['sessions.guide']}</small> :
                <label>{text['sessions.move']}<select disabled={!movable} value={z.value}
                  onChange={e => move(s, zones.find(zone => zone.value === e.target.value))}>
                  {zones.filter(zone => accepts(s, zone)).map(zone => <option key={zone.value} value={zone.value}>
                    {zone.profile.name} · {zone.title}
                  </option>)}
                </select></label>}
              {s.session_policy === 'fresh_independent' && <small>{text['sessions.independent']}</small>}
              {s.session_policy === 'fresh' && <small>{text['sessions.fresh']}</small>}
            </div>;
          })}
        </div>;
      })}
      {!p.read_only && <button className="subtle" disabled={busy || data.conflict} onClick={() => change({ agent: p.id, add_session: true })}>
        <Plus size={14}/>{text['sessions.new']}</button>}
    </section>)}
    <details className="session-passive"><summary>{text['sessions.passive']}</summary>
      {data.stages.filter(s => !s.agent_id).map(s => <button key={s.id} className="subtle"
        aria-label={format('agent.configure', { stage: label('stage', s.id) })} onClick={() => edit(s.id)}>{label('stage', s.id)}</button>)}
    </details>
  </section>;
}
