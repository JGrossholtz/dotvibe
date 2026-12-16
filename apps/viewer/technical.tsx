import { useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import type { discovery } from '../../packages/core/discovery.js';
import { text } from './language.js';
import { Markdown } from './markdown.js';
import { useRead } from './use-read.js';
import './specs.css';

type Library = ReturnType<ReturnType<typeof discovery>['technical']>;
export default function Technical({refresh,setup}:{refresh:number;setup:()=>void}) {
  const {data,error} = useRead<Library>('discovery/technical',refresh);
  const [selected,select] = useState({index:0,line:-1});
  const [open,toggle] = useState(false);
  if (!data) return <p role="status">{error ?? text['docs.load']}</p>;
  const file = data[selected.index] ?? data[0];
  if (!file) return <p className="spec-empty">{text['docs.noDesign']}</p>;
  const section = file.sections.find(s=>s.line===selected.line);
  const source = section ? file.source.split('\n').slice(section.line,section.end).join('\n') : file.source;
  return <section className="specs">
    <button className="spec-browse" aria-expanded={open} onClick={()=>toggle(!open)}>
      {text['board.technical']}{open ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
    </button>
    <div className={'spec-index'+(open?' is-open':'')}>
      <div className="technical-tree">
        {data.map((doc,index)=><details key={doc.file+index} open={file===doc}>
          <summary>{doc.sections.find(s=>s.level===1)?.title ?? doc.file}
            {doc.branch && <small>{text['docs.draft']}</small>}</summary>
          <button aria-pressed={file===doc && !section} onClick={()=>{select({index,line:-1});toggle(false);}}>
            <FileText size={14}/>{doc.file.split('/').pop()}</button>
          {doc.sections.filter(s=>s.level>0).map(s=><button key={s.line}
            style={{paddingLeft:12*s.level}} aria-pressed={file===doc && section===s}
            onClick={()=>{select({index,line:s.line});toggle(false);}}>{s.title}</button>)}
        </details>)}
      </div>
    </div>
    <div className="spec-reader">
      <div className="spec-tools"><code>{file.file}</code>
        {file.branch && <><code>{file.branch}</code><button onClick={setup}>{text['audit.initialization']}</button></>}</div>
      <div className="spec-page" key={file.file+selected.index+':'+selected.line}>
        <Markdown source={source} anchor={null} resolve={()=>undefined}/>
      </div>
    </div>
  </section>;
}
