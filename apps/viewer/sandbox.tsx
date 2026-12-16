import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Sandbox } from '../../packages/core/sandbox.js';
import { request } from './api.js';
import { text } from './language.js';

type Settings = {config?: Sandbox; available: string[]; revision: string};

export function SandboxPanel({setup,onSaved}: {setup?:boolean;onSaved?:()=>Promise<void>}) {
  const [settings,set] = useState<Settings>();
  const [paths,select] = useState<string[]>([]);
  const [extra,edit] = useState('');
  const [busy,saving] = useState(false);
  const [saved,confirm] = useState(false);
  const [error,fail] = useState('');
  function load(value: Settings) {
    set(value);
    select(value.config?.paths ?? value.available.filter(dir=>dir==='/usr/bin'));
    edit(value.config?.extra.join('\n') ?? '');
  }
  useEffect(()=>{request<Settings>('sandbox').then(load,e=>fail(e.message));},[]);
  async function save(){
    if (!settings) return;
    saving(true);
    fail('');
    try {
      load(await request<Settings>('sandbox',{revision:settings.revision,id:crypto.randomUUID(),
        body:{paths,extra:extra.split('\n').map(s=>s.trim()).filter(Boolean)}}));
      await onSaved?.();
      confirm(true);
    } catch(e) {fail((e as Error).message);}
    finally {saving(false);}
  }
  return <section className="sandbox">
    <details open={!!setup && !!settings && !settings.config}>
      <summary><ShieldCheck size={18}/><h2>{text['sandbox.title']}</h2></summary>
      <p>{text['sandbox.scope']}</p>
      <p>{text['sandbox.privacy']}</p>
      {settings && <fieldset disabled={busy} onChange={()=>confirm(false)}>
        <legend>{text['sandbox.paths']}</legend>
        <div className="sandbox-options">{[...new Set([...settings.available,...paths])].map(dir=>
          <label key={dir}><input type="checkbox" checked={paths.includes(dir)}
            onChange={e=>select(e.target.checked?[...paths,dir]:paths.filter(p=>p!==dir))}/><code>{dir}</code></label>)}</div>
        <label>{text['sandbox.extra']}<textarea rows={2} placeholder={text['sandbox.placeholder']} value={extra}
          onChange={e=>edit(e.target.value)}/></label>
        <button className="primary" onClick={save}>{text['sandbox.save']}</button>
      </fieldset>}
    </details>
    {saved && <strong role="status">{text['sandbox.saved']}</strong>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
