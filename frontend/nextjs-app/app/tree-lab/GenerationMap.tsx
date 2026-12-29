import {useEffect,useMemo,useRef} from 'react';
import type {Data} from './data';

const rowHeight=14;
export default function GenerationMap({data,id,matches,filtered,jump}:{
 data:Data;id:number;matches:number[];filtered:boolean;jump:(id:number)=>void;
}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const {nodes,levels}=data;
 const counts=useMemo(()=>levels.map((start,i)=>(levels[i+1]??nodes.length+1)-start),[levels,nodes]);
 const width=Math.max(...counts);
 const selected=nodes[id-1];
 const column=id-levels[selected.level-1],row=selected.level-1;
 const hits=useMemo(()=>{
  const result=levels.map(()=>0);
  for(const match of matches)result[nodes[match-1].level-1]++;
  return result;
 },[levels,nodes,matches]);
 useEffect(()=>{
  const ctx=canvas.current?.getContext('2d');
  if(!ctx)return;
  ctx.clearRect(0,0,width,levels.length*rowHeight);
  ctx.fillStyle=filtered?'#d3e2e8':'#167367';
  for(const node of nodes){
   const y=node.level-1;
   ctx.fillRect(node.id-levels[y],y*rowHeight+2,1,10);
  }
  ctx.fillStyle='#1655c0';
  for(const match of matches){
   const y=nodes[match-1].level-1;
   ctx.fillRect(match-levels[y],y*rowHeight+2,1,10);
  }
  ctx.fillStyle='#b32a18';
  ctx.fillRect(column,row*rowHeight,1,rowHeight);
 },[levels,nodes,width,filtered,matches,column,row]);
 function center(){
  const panel=canvas.current?.parentElement;
  if(panel)panel.scrollTo(column*2-panel.clientWidth/2,row*rowHeight-panel.clientHeight/2);
 }
 return <details className="generationMap" onToggle={e=>{if(e.currentTarget.open)center();}}>
  <summary>Whole tree map · {nodes.length.toLocaleString('en-IN')} people</summary>
  <p>Each row is one generation, oldest first. Each narrow mark is one person. Blue marks show matches and red marks the selection. Scroll across or down and tap a mark to open its branch.</p>
  <div className="labRow">
   <label>Generation <select value={selected.level} onChange={e=>jump(levels[Number(e.target.value)-1])}>
    {counts.map((count,i)=><option key={i} value={i+1}>Level {i+1} · {count} people{filtered?' · '+hits[i]+' matches':''}</option>)}
   </select></label>
   <button onClick={center}>Locate selection</button>
   <button disabled={column===0} onClick={()=>jump(id-1)}>Previous person</button>
   <button disabled={column===counts[row]-1} onClick={()=>jump(id+1)}>Next person</button>
  </div>
  <p>Level {selected.level} · Person {column+1} of {counts[row]} · {selected.name} #{id}</p>
  <div className="mapScroll" tabIndex={0} aria-label="Scrollable generation map">
   <canvas ref={canvas} width={width} height={levels.length*rowHeight} style={{width:width*2,height:levels.length*rowHeight}}
    aria-label="All generations by person number" onClick={e=>{
     const rect=e.currentTarget.getBoundingClientRect();
     const y=Math.floor((e.clientY-rect.top)/rowHeight);
     const x=Math.floor((e.clientX-rect.left)*width/rect.width);
     if(x>=0&&x<counts[y])jump(levels[y]+x);
    }}/>
  </div>
 </details>;
}
