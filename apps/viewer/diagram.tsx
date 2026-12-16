import { useMemo, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { renderMermaidSVG } from 'beautiful-mermaid';
import { format, text } from './language.js';
import { Dialog } from './shared.js';

function picture(source:string) {
  if (source.length>12000 || source.split('\n').length>140 ||
      !/^\s*(sequenceDiagram|flowchart|graph|classDiagram|stateDiagram-v2)\b/.test(source) ||
      /^\s*(click|style|classDef|linkStyle|%%\{)\b/im.test(source)) return;
  try {
    const svg=renderMermaidSVG(source,{bg:'#f8fbfa',fg:'#163c35',accent:'#077761',muted:'#395a51',font:'Arial'})
      .replace(/@import[^\n]+/g,'');
    // Keep generated XML in image context. Only extract numbers and text for
    // local section links. Never inject project markup into the document.
    const xml=new DOMParser().parseFromString(svg,'image/svg+xml');
    if (xml.documentElement.localName!=='svg' || xml.querySelector('script,image,foreignObject,a')) return;
    const width=Number(xml.documentElement.getAttribute('width'));
    const height=Number(xml.documentElement.getAttribute('height'));
    if (!(width>0 && height>0 && width<20000 && height<20000)) return;
    const blocks=[...xml.querySelectorAll('g.node, g.actor, g.class-node')].flatMap(g=>{
      const rect=g.querySelector('rect');
      const name=g.getAttribute('data-label');
      if(!rect || !name) return [];
      const percent=(key:string,size:number)=>100*Number(rect.getAttribute(key))/size+'%';
      return [{name,style:{left:percent('x',width),top:percent('y',height),
        width:percent('width',width),height:percent('height',height)}}];
    });
    const label = /^\s*sequenceDiagram/.test(source) ? text['docs.sequence'] :
      /^\s*(flowchart|graph)/.test(source) ? text['docs.flow'] : text['docs.diagram'];
    return {src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),label,blocks,width};
  } catch { return; }
}

export default function Diagram({source,links}:{source:string;links:Map<string,()=>void>}) {
  const [large,expand]=useState(false);
  const [failed,fail]=useState(false);
  const image=useMemo(()=>picture(source),[source]);
  const raw=<pre><code>{source}</code></pre>;
  if(!image || failed) return raw;
  const chart=(zoom:boolean)=>{
    return <div className="diagram-canvas" style={{width:zoom ? Math.max(image.width*1.6,680) : '100%', maxWidth:zoom ? undefined : image.width*1.25}}>
      <img src={image.src} alt={image.label} onError={()=>fail(true)}/>
      {image.blocks.map(({name,style},i)=>{
        const go=links.get(name.toLowerCase());
        const label=format('docs.openSection',{name});
        return go && <button key={i} style={style} aria-label={label} title={label}
          onClick={()=>{expand(false);go();}}/>;
      })}
    </div>;
  }
  return <figure className="doc-diagram">
    {chart(false)}
    <figcaption><button className="subtle" onClick={()=>expand(true)}><Maximize2 size={14}/>{text['docs.enlarge']}</button>
      <details><summary>{text['docs.diagramSource']}</summary>{raw}</details>
    </figcaption>
    {large && <Dialog className="diagram-dialog" close={()=>expand(false)}>
      <h2 id="dialog-heading">{image.label}</h2><div className="diagram-zoom">{chart(true)}</div>
    </Dialog>}
  </figure>;
}
