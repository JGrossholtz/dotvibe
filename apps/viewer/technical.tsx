import { useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import type { discovery } from '../../packages/core/discovery.js';
import { text } from './language.js';
import { Markdown } from './markdown.js';
import { useRead } from './use-read.js';
import './specs.css';

type Library = ReturnType<ReturnType<typeof discovery>['technical']>;
type Document = Library[number];

function numbered(doc:Document) {
  const levels:number[]=[];
  return doc.sections.filter(s=>s.level>0).map(section=>{
    levels.length=Math.min(levels.length,section.level);
    while (levels.length<section.level) levels.push(levels.length===section.level-1 ? 0 : 1);
    const i=section.level-1;
    levels[i]=(levels[i]??0)+1;
    return {...section,number:levels.join('.')};
  });
}

export default function Technical({refresh,setup}:{refresh:number;setup:()=>void}) {
  const {data,error} = useRead<Library>('discovery/technical',refresh);
  const [selected,select] = useState({index:0,line:-1});
  const [open,toggle] = useState(false);
  const [raw,showRaw] = useState(false);
  if (!data) return <p role="status">{error ?? text['docs.load']}</p>;
  const file = data[selected.index] ?? data[0];
  if (!file) return <p className="spec-empty">{text['docs.noDesign']}</p>;
  function openSection(index:number,line:number) {
    select({index,line}); toggle(false); showRaw(false);
  }
  const links=new Map<string,()=>void>();
  for (const s of file.sections) {
    const name=s.title.toLowerCase();
    if (!links.has(name)) links.set(name,()=>openSection(selected.index,s.line));
  }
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
          <button aria-pressed={file===doc && !section} onClick={()=>openSection(index,-1)}>
            <FileText size={14}/>{doc.file.split('/').pop()}</button>
          {numbered(doc).map(s=><button key={s.line}
            style={{paddingLeft:12*s.level}} aria-pressed={file===doc && section?.line===s.line}
            onClick={()=>openSection(index,s.line)}><span aria-hidden="true">{s.number}</span>{s.title}</button>)}
        </details>)}
      </div>
    </div>
    <div className="spec-reader">
      <div className="spec-tools"><code>{file.file}</code>
        <button className="subtle" onClick={()=>showRaw(!raw)}>{text[raw?'docs.rendered':'docs.raw']}</button>
        {file.branch && <><code>{file.branch}</code><button onClick={setup}>{text['audit.initialization']}</button></>}</div>
      <div className="spec-page" key={file.file+selected.index+':'+selected.line}>
        {raw ? <pre className="spec-source">{data[selected.index]?.source}</pre> :
          <Markdown source={source} sections={links} anchor={null} resolve={()=>undefined}/>}
      </div>
    </div>
  </section>;
}
