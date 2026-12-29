'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import TreeVoice from '../dashboard/TreeVoice';
import GenerationMap from './GenerationMap';
import '../dashboard/family-search.css';
import {build,branch,predicate,type Data} from './data';
import './lab.css';

export default function TreeLab(){
 const [data,setData]=useState<Data>();
 useEffect(()=>{const timer=setTimeout(()=>setData(build()),10);return ()=>clearTimeout(timer);},[]);
 return <main className="lab"><header><small>MYAAPTHA / TEST WORKSPACE</small><h1>Family tree lab</h1>
 <p>Synthetic people only. Nothing is saved or sent to members. Ages are search samples, not a historical timeline.</p></header>
 {data?<Explorer data={data}/>:<p role="status">Building 60 generations on this device…</p>}</main>;
}
function Explorer({data}:{data:Data}){
 const [query,setQuery]=useState(''),[ids,setIds]=useState<number[]>([]),[index,setIndex]=useState(0);
 const [id,select]=useState(1),[depth,setDepth]=useState(1),[zoom,setZoom]=useState(1);
 const [busy,setBusy]=useState(false),[elapsed,setElapsed]=useState(0);
 const viewport=useRef<HTMLDivElement>(null);
 const {nodes,groups,levels}=data;
 const person=nodes[id-1];
 const {people,layout}=useMemo(()=>branch(data,id,depth),[data,id,depth]);
 function find(value:string){
  if(value===query){if(ids.length){setIndex(0);select(ids[0]);}return;}
  setQuery(value);setIds([]);setIndex(0);setBusy(!!value.trim());
 }
 useEffect(()=>{
  if(!query.trim())return;
  const matches=predicate(query),result:number[]=[];
  let offset=0,start=0;
  function scan(){
   if(!offset)start=performance.now();
   const end=Math.min(nodes.length,offset+1800);
   for(;offset<end;offset++)if(matches(nodes[offset]))result.push(offset+1);
   if(offset<nodes.length){timer=window.setTimeout(scan,0);return;}
   setIds(result);setBusy(false);setElapsed(Math.round(performance.now()-start));
   if(result.length)select(result[0]);
  }
  let timer=window.setTimeout(scan,250);
  return ()=>window.clearTimeout(timer);
 },[query,nodes]);
 function step(delta:number){
  if(!ids.length)return;
  const next=(index+delta+ids.length)%ids.length;
  setIndex(next);select(ids[next]);
 }
 function jump(target:number){find('');select(target);}
 function goToResult(n:number){
  if(n<0||n>=ids.length)return;
  setIndex(n);select(ids[n]);
 }
 function spoken(value:string){
  const command=value.toLowerCase().trim();
  if(['next page','अगला पेज','తర్వాతి పేజీ'].includes(command))return goToResult(page+10);
  if(['previous page','पिछला पेज','మునుపటి పేజీ'].includes(command))return goToResult(page-10);
  if(['last person','आखिरी व्यक्ति','చివరి వ్యక్తి'].includes(command))return jump(nodes.length);
  if(['three wives','तीन पत्नियां','ముగ్గురు భార్యలు'].includes(command))return jump(1);
  if(['all ancestors','सभी पूर्वज','అందరు పూర్వీకులు'].includes(command))return setDepth(60);
  find(value);
 }
 const fit=()=>setZoom(Math.max(.12,Math.min(1,(viewport.current?.clientWidth||800)/layout.width,520/layout.height)));
 useEffect(()=>{
  const point=layout.positions.get(id)!,v=viewport.current!;
  v.scrollTo((point.x+64)*zoom-v.clientWidth/2,(point.y+51)*zoom-v.clientHeight/2);
 },[id,layout,zoom]);
 useEffect(()=>{
  const v=viewport.current;
  if(v)setZoom(Math.max(.7,Math.min(1,v.clientWidth/layout.width)));
 },[layout]);
 const controls={fit,zoomIn:()=>setZoom(z=>Math.min(2,z*1.25)),zoomOut:()=>setZoom(z=>Math.max(.12,z/1.25)),resetZoom:()=>setZoom(1),focusOwner:()=>jump(1)};
 const page=Math.floor(index/10)*10;
 return <>
 <section><div className="labRow"><strong>{nodes.length.toLocaleString('en-IN')} people</strong><strong>{levels.length} levels</strong><strong>{groups.length.toLocaleString('en-IN')} households</strong></div>
 <label htmlFor="labQuery">Search all people</label>
 <div className="labRow"><input id="labQuery" type="search" placeholder="Try Ravi Rao or level:60" value={query} onChange={e=>find(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')step(e.shiftKey?-1:1);}}/>
 <button onClick={()=>find('')}>Clear</button></div>
 <TreeVoice find={spoken} step={step} clear={()=>find('')} controls={controls}/>
 <details><summary>More voice commands</summary>
 <p>Next page · Previous page · Last person · Three wives · All ancestors</p>
 <p lang="te">తర్వాతి పేజీ · మునుపటి పేజీ · చివరి వ్యక్తి · ముగ్గురు భార్యలు · అందరు పూర్వీకులు · స్థాయి 60</p>
 <p lang="hi">अगला पेज · पिछला पेज · आखिरी व्यक्ति · तीन पत्नियां · सभी पूर्वज · स्तर 60</p>
 </details>
 <div className="labRow">{['Ravi Rao','gender:female age:30-50','place:"New Delhi"','profession:Teacher','relation:Wife','surname:Reddy level:60','id:'+nodes.length].map(q=><button key={q} onClick={()=>find(q)}>{q}</button>)}</div>
 <p>Combine name, surname, city, location, place, gender, profession, occupation, relation, relationship, age, level or id. Try age:&gt;=60 or say “level sixty”.</p>
 {query.trim()&&<div role="status">{busy?'Searching…':ids.length+' matches · '+elapsed+' ms'}</div>}
 {!!ids.length&&<><div className="labRow"><button onClick={()=>step(-1)}>Previous</button>{index+1} of {ids.length}<button onClick={()=>step(1)}>Next</button>
 <button disabled={!page} onClick={()=>goToResult(page-10)}>Previous page</button>
 <button disabled={page+10>=ids.length} onClick={()=>goToResult(page+10)}>Next page</button>
 <button onClick={()=>goToResult(ids.length-1)}>Last match</button></div>
 <div className="labRow">{ids.slice(page,page+10).map((x,i)=><button key={x} aria-pressed={x===id} onClick={()=>{setIndex(page+i);select(x);}}>{nodes[x-1].name} #{x}</button>)}</div></>}
 <GenerationMap data={data} id={id} matches={ids} filtered={!!query.trim()} jump={jump}/>
 </section>
 <section><h2>{person.name} · #{id}</h2><p>Level {person.level} · {person.gender} · {person.detail.location} · {person.detail.occupation} · Born {person.detail.dateOfBirth} · {person.relationship?.type}</p>
 <div className="labRow"><select aria-label="Jump to level" value={person.level} onChange={e=>jump(levels[Number(e.target.value)-1])}>{levels.map((x,i)=><option key={x} value={i+1}>Level {i+1}</option>)}</select>
 <button onClick={()=>jump(1)}>Three wives</button><button onClick={()=>jump(groups[113].members[0])}>Another family</button>
 <button onClick={()=>jump(groups[17].members[0])}>Single parent</button>
 <button onClick={()=>jump(nodes.length)}>Last person</button></div>
 <div className="labRow"><select aria-label="Branch depth" value={depth} onChange={e=>setDepth(Number(e.target.value))}><option value="1">Immediate family</option><option value="2">Two levels</option><option value="60">All ancestors</option></select>
 <button onClick={fit}>Fit branch</button><button onClick={controls.zoomOut}>−</button><button onClick={controls.resetZoom}>{Math.round(zoom*100)}%</button><button onClick={controls.zoomIn}>+</button></div>
 <p>{people.length} people drawn. Select a card to explore its branch. Pink links show spouses. Blue links show parentage. Child cards identify the mother by number when recorded.</p>
 <div className="labView" ref={viewport}><div style={{width:layout.width*zoom,height:layout.height*zoom,overflow:'hidden'}}>
 <div style={{width:layout.width,height:layout.height,transform:'scale('+zoom+')',transformOrigin:'top left',position:'relative'}}>
 <svg width={layout.width} height={layout.height} aria-hidden="true">{people.map(p=>{
 const row=p.relationship!,a=layout.positions.get(row.relativeToUserId!),b=layout.positions.get(p.id)!,c=layout.positions.get(row.coParentUserId!);
 if(!a)return null;
 const x=a.x+64,y=a.y+102,end=b.x+64;
 if(row.type==='Wife'){const lane=y+12+groups[p.group].members.indexOf(p.id)*14;return <path key={p.id} d={`M${x} ${y} V${lane} H${end} V${b.y+102}`} stroke="#b73967" fill="none"/>;}
 const mother=groups[nodes[row.relativeToUserId!-1].group].members.indexOf(row.coParentUserId!);
 const mid=y+75+Math.max(0,mother)*19;
 const color=['#246b96','#006a80','#3544ab','#3978af'][Math.max(0,mother)];
 return <path key={p.id} d={`M${x} ${y} V${mid} H${end} V${b.y} `+(c?`M${c.x+64} ${c.y+102} V${mid} H${end}`:'')} fill="none" stroke={color}/>;
 })}</svg>
 {people.map(p=>{const point=layout.positions.get(p.id)!;return <button key={p.id} className="labNode" style={{left:point.x,top:point.y}} aria-pressed={id===p.id} onClick={()=>jump(p.id)}><small>{p.relationship?.type} · L{p.level}</small><b>{p.name}</b>#{p.id}{p.relationship?.coParentUserId&&<small>Mother #{p.relationship.coParentUserId}</small>}</button>;})}
 </div></div></div></section></>;
}
