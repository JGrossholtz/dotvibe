import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, Network } from 'lucide-react';
import type { RecordLink, specRecords } from '../../packages/core/record-links.js';
import { text } from './language.js';
import { Dialog } from './shared.js';
import { useRead } from './use-read.js';
import './record-links.css';

const relation = {
  implements: text['records.implements'], expresses: text['records.expresses'],
  changes: text['records.changes'], verifies: text['records.verifies']
};

export function LinkSource({ link }: { link: RecordLink }) {
  return <div className="link-source">
    <strong>{link.origin} {relation[link.relation]} {link.target}</strong>
    <span>{link.source}</span><code>{link.revision}</code>
  </div>;
}

function RecordList({ start, close }: { start: string; close: () => void }) {
  const [path, navigate] = useState([{ id: start, subtree: false }]);
  const { id, subtree } = path.at(-1)!;
  const { data, error } = useRead<ReturnType<typeof specRecords>>(
    'specs/' + id + '/related' + (subtree ? '?scope=subtree' : ''));
  return <Dialog heading="records-heading" className="records" close={close}>
    <h2 id="records-heading">{text['records.title']}</h2>
    <div className="record-path">
      {path.length > 1 && <button className="subtle" onClick={() => navigate(path.slice(0, -1))}>
        <ArrowLeft size={16}/>{text['trace.back']}</button>}
      <code>{id}</code>
    </div>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">{text['docs.load']}</p> : <>
      <strong>{data.record.title}</strong>
      {['spec', 'block', 'ticket'].includes(data.record.kind) && <label className="record-path">
        <input type="checkbox" checked={subtree}
          onChange={() => navigate([...path.slice(0, -1), { id, subtree: !subtree }])}/>
        {text['trace.subtree']}
      </label>}
      {!data.records.length && <p>{text['records.none']}</p>}
      {data.records.map(item => <section key={item.id}>
        <button data-related={item.id} disabled={item.missing}
          onClick={() => navigate([...path, { id: item.id, subtree: false }])}>
          <span><small>{text[item.direct ? 'docs.direct' : 'docs.inherited']} · {item.id}</small>
            {item.missing ? text['docs.unavailable'] : item.title}</span>
          {!item.missing && <ChevronRight size={16}/>}
        </button>
        {data.links.filter(link => [link.origin, link.target].includes(item.id)).map(link =>
          <LinkSource key={JSON.stringify([link.origin, link.relation, link.target])} link={link}/>)}
      </section>)}
    </>}
  </Dialog>;
}

export function RecordLinks({ id }: { id: string }) {
  const [active, show] = useState(false);
  return <>
    <button className="subtle" type="button" onClick={() => show(true)}>
      <Network size={16}/>{text['records.title']}
    </button>
    {active && createPortal(<RecordList start={id} close={() => show(false)}/>, document.body)}
  </>;
}
