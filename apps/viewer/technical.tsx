import { groupModules, technicalSections } from '../../packages/core/technical-sections.js';
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import type { discovery } from '../../packages/core/discovery.js';
import { text } from './language.js';
import { Markdown } from './markdown.js';
import { useRead } from './use-read.js';
import { requirementHeading } from '../../packages/core/markers.js';
import './specs.css';

type Library = ReturnType<ReturnType<typeof discovery>['technical']>;
type Document = Library[number];

// Earlier outlines had a heading per requirement. Group their existing
// technical notes by the cited implementation file, never changing the draft.
function readingView(doc:Document) {
  if (!doc.branch || !/^# (?:\[SPEC-\d+-PROJECT\] )?Architecture\n/.test(doc.source)) return doc;
  const lines=doc.source.split('\n');
  const rules=doc.sections.filter(s=>s.level===2 && /^\[REQ-\d+-/.test(s.title));
  if (!rules.length) {
    const source = groupModules(doc.source, doc.sections);
    return source === doc.source ? doc : { ...doc, source, sections: technicalSections(source, doc.file) };
  }
  if (rules.length!==doc.sections.length-1) return doc;
  const modules=new Map<string,{name:string;notes:string;refs:string[]}[]>();
  let current:{name:string;notes:string;refs:string[]}|undefined;
  for (const section of rules) {
    const marker=/^\[(REQ-\d+-[^\]]+)\]/.exec(section.title)?.[1];
    const location=/^\[(SPEC-\d+-[^\]]+)\] (.+):(\d+)$/.exec(lines[section.line+2] ?? '');
    if (!marker || !location) return doc;
    const notes=lines.slice(section.line+3,section.end).join('\n').trim();
    if (!notes.startsWith('Parent [')) {
      const file=location[2]!;
      const parts=modules.get(file) ?? [];
      current={name:requirementHeading(marker),notes,refs:['['+location[1]+']']};
      parts.push(current);
      modules.set(file,parts);
    }
    if (!current) return doc;
    current.refs.push('['+marker+'] '+location[2]+':'+location[3]);
  }
  const source:string[]=[];
  const sections:Document['sections']=[];
  function start(title:string,level:number) {
    const section={title,level,line:source.length,end:0,ids:[]};
    sections.push(section);
    source.push('#'.repeat(level)+' '+title,'');
    return section;
  }
  const root=start(text['docs.context'],1);
  const overview=lines.slice(1,rules[0]!.line).filter(line=>!/^\[SPEC-\d+-[^\]]+\]$/.test(line));
  // Older reports often end a long overview with the only system diagram.
  const diagram=overview.indexOf('```mermaid');
  const end=overview.indexOf('```',diagram+1);
  if (diagram>0 && end>diagram) {
    const figure=overview.splice(diagram,end-diagram+1);
    const intro=overview.findIndex(line=>line.startsWith('Draft from '));
    source.push(...overview.splice(0,intro+1),'',...figure,'');
    if (overview.some(line=>line.trim())) source.push('**'+text['docs.notes']+'**','');
  }
  source.push(...overview);
  for (const [file,parts] of modules) {
    const module=start(file,2);
    for(const part of parts) {
      const detail=start(part.name,3);
      source.push(part.refs.join(' · '),'',...part.notes.split('\n'),'');
      detail.end=source.length;
    }
    module.end=source.length;
  }
  root.end=source.length;
  return {...doc,source:source.join('\n'),sections};
}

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
  const documents=useMemo(()=>data?.map(readingView) ?? [],[data]);
  if (!data) return <p role="status">{error ?? text['docs.load']}</p>;
  const file = documents[selected.index] ?? documents[0];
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
        {documents.map((doc,index)=><details key={doc.file+index} open={file===doc}>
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
