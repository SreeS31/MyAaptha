'use client';
import {useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {familyTopology,familyVisible,layoutFamily,type FamilyPerson} from '../lib/family-layout';
import type {NetworkRelationship} from '../lib/api';
import './family-diagram.css';
import './family-birth-date-review.css';
import MotherTongueSelect from '../components/MotherTongueSelect';
import FamilyInsights from './FamilyInsights';
import {localizedFamilyLabels,useFamilyLabelLanguage} from '../lib/localized-family-labels';
import {familyPerspective} from '../lib/family-perspective';
import {FamilySearch,useFamilySearch} from './FamilySearch';
import {missingFamilyDetails} from '../lib/family-explorer';
import type {FamilySearchDetail} from '../lib/family-search';
import {authenticatedRequest} from '../lib/api';
export default function FamilyDiagram({people,relationships,root,selfUserId,view,expandAllToken,revealRequest,renderPerson}:{people:FamilyPerson[];relationships:NetworkRelationship[];root:number;selfUserId?:number;view:string;expandAllToken:number;revealRequest?:{personId:number;token:number};renderPerson:(person:FamilyPerson)=>ReactNode}){
 const topology=useMemo(()=>familyTopology(people,relationships,root,selfUserId),[people,relationships,root,selfUserId]);
 const recent=useMemo(()=>relationships.slice().sort((a,b)=>b.id-a.id).slice(0,10).map(row=>row.person.id),[relationships]);
 const [showRecent,setShowRecent]=useState(true);
 const [reference,setReference]=useState(root);
 useEffect(()=>{if(!topology.known.has(reference))setReference(root);},[topology,reference,root]);
 const english=useMemo(()=>familyPerspective(topology,people,reference),[topology,people,reference]);
 const {language,saveLanguage,saving,error:languageError}=useFamilyLabelLanguage();
 const [details,setDetails]=useState<Map<number,FamilySearchDetail>>(new Map());
 const [searchError,setSearchError]=useState(false);
 useEffect(()=>{let active=true;setSearchError(false);void authenticatedRequest<FamilySearchDetail[]>('/api/network/relationships/search-metadata').then(rows=>{if(active&&Array.isArray(rows))setDetails(new Map(rows.map(row=>[row.id===selfUserId?root:row.id,row])));}).catch(()=>{if(active)setSearchError(true);});return()=>{active=false;};},[relationships,selfUserId,root]);
 const perspective=useMemo(()=>localizedFamilyLabels(language,topology,people,reference,english,details),[language,topology,people,reference,english,details]);
 const search=useFamilySearch(people,english,details,perspective);
 const [reviewBirthDates,setReviewBirthDates]=useState(false);
 const [reviewDetails,setReviewDetails]=useState(false);
 const missingDetails=useMemo(()=>{
  const missing=new Map<number,string[]>();
  for(const person of people){
   const metadata=details.get(person.id);
   if(!metadata)continue;
   const fields=missingFamilyDetails(person,metadata);
   if(fields.length)missing.set(person.id,fields);
  }
  return missing;
 },[people,details]);

 const [expanded,setExpanded]=useState<Set<number>>(new Set()),[showAll,setShowAll]=useState(false),[zoom,setZoom]=useState(1),[focus,setFocus]=useState(root),[fitRequest,setFitRequest]=useState(0);
 const viewport=useRef<HTMLDivElement>(null),initialized=useRef(false),consumed=useRef<number|undefined>(undefined),expandedAllConsumed=useRef(0),marker=useId().replace(/:/g,'');
 useEffect(()=>{if(!initialized.current&&relationships.length){setExpanded(new Set([root,...Array.from(topology.parents.get(root)||[])]));initialized.current=true;setFitRequest(n=>n+1);const requested=Number(new URL(window.location.href).searchParams.get('person')),target=topology.known.has(requested)?requested:recent[0];if(target!==undefined){setFocus(target);requestAnimationFrame(()=>viewport.current?.scrollIntoView({block:'center',behavior:'auto'}));}}},[relationships.length,topology,root,recent]);
 useEffect(()=>{if(revealRequest&&consumed.current!==revealRequest.token&&topology.known.has(revealRequest.personId)){consumed.current=revealRequest.token;setShowRecent(true);setFocus(revealRequest.personId);requestAnimationFrame(()=>viewport.current?.scrollIntoView({block:'center',behavior:'auto'}));}},[revealRequest,topology]);
 useEffect(()=>{if(expandAllToken&&expandedAllConsumed.current!==expandAllToken){expandedAllConsumed.current=expandAllToken;setExpanded(new Set(people.map(p=>p.id)));setShowAll(true);setFocus(root);}},[expandAllToken,people,root]);
 const visible=useMemo(()=>familyVisible(topology,root,expanded,showAll,focus,showRecent?recent:[]),[topology,root,expanded,showAll,focus,showRecent,recent]);
 const layout=useMemo(()=>layoutFamily(people,topology,visible,root,view==='compact'),[people,topology,visible,root,view]);
 useLayoutEffect(()=>{const frame=requestAnimationFrame(()=>{const el=viewport.current;if(!el)return;const next=matchMedia('(max-width:760px)').matches ? .85 : Math.max(.9,Math.min(1,(el.clientWidth-40)/layout.width,(el.clientHeight-40)/layout.height));setZoom(next);});return()=>cancelAnimationFrame(frame);},[fitRequest,view]);
 const zoomValue=useRef(zoom);
 const renderedZoom=useRef(zoom);
 const canvas=useRef<HTMLDivElement>(null);
 const zoomAnchor=useRef<{x:number;y:number;sceneX:number;sceneY:number}|null>(null);
 useLayoutEffect(()=>{
  zoomValue.current=zoom;
  renderedZoom.current=zoom;
  const el=viewport.current;
  const anchor=zoomAnchor.current;
  zoomAnchor.current=null;
  if(el&&canvas.current&&anchor){
   const view=el.getBoundingClientRect(),scene=canvas.current.getBoundingClientRect();
   el.scrollTo({
    left:el.scrollLeft+scene.left-view.left+anchor.sceneX*zoom-anchor.x,
    top:el.scrollTop+scene.top-view.top+anchor.sceneY*zoom-anchor.y,
    behavior:'instant',
   });
   return;
  }
  const frame=requestAnimationFrame(()=>{
   const el=viewport.current,point=layout.positions.get(focus);
   if(el&&point)el.scrollTo({left:Math.max(0,(point.x+layout.nodeWidth/2)*zoom-el.clientWidth/2),top:Math.max(0,(point.y+layout.nodeHeight/2)*zoom-el.clientHeight*.55),behavior:'auto'});
  });
  return()=>cancelAnimationFrame(frame);
 },[layout,focus,zoom]);
 const zoomAt=useCallback((next:number,pointer?:{x:number;y:number})=>{
  const el=viewport.current;
  if(!el||!canvas.current)return;
  const old=zoomValue.current,value=Math.max(.08,Math.min(1.5,next));
  if(old===value)return;
  const view=el.getBoundingClientRect(),scene=canvas.current.getBoundingClientRect();
  const x=pointer?.x??el.clientLeft+el.clientWidth/2,y=pointer?.y??el.clientTop+el.clientHeight/2;
  zoomAnchor.current=value===renderedZoom.current?null:{
   x,y,sceneX:(x+view.left-scene.left)/renderedZoom.current,sceneY:(y+view.top-scene.top)/renderedZoom.current,
  };
  zoomValue.current=value;
  setZoom(value);
 },[]);
 useEffect(()=>{
  const el=viewport.current;
  if(!el)return;
  const onWheel=(event:WheelEvent)=>{
   if(!event.ctrlKey&&!event.metaKey)return;
   if(event.target instanceof Element&&event.target.closest('input,select,textarea'))return;
   event.preventDefault();
   const bounds=el.getBoundingClientRect();
   const unit=event.deltaMode===1?16:event.deltaMode===2?el.clientHeight:1;
   zoomAt(zoomValue.current*Math.exp(-event.deltaY*unit*.002),{x:event.clientX-bounds.left,y:event.clientY-bounds.top});
  };
  el.addEventListener('wheel',onWheel,{passive:false});
  return()=>el.removeEventListener('wheel',onWheel);
 },[zoomAt]);
 function reveal(id:number){setFocus(id);requestAnimationFrame(()=>viewport.current?.scrollIntoView({block:'center',behavior:'auto'}));}
 const latestRow=relationships.reduce<NetworkRelationship|undefined>((latest,row)=>!latest||row.id>latest.id?row:latest,undefined),latest=people.find(person=>person.id===latestRow?.person.id);
 const centers=(ids:number[])=>ids.map(id=>layout.positions.get(id)).filter((p):p is {x:number;y:number}=>!!p).map(p=>({x:p.x+layout.nodeWidth/2,y:p.y+layout.nodeHeight}));
 const pairPorts=new Map<string,{x:number;y:number}>(),pairLines:ReactNode[]=[];
 const colors=['#246b91','#8050a0','#15785d','#9a5f1d','#9d3d6b','#365b9e'];
 const familyGroups=topology.groups.filter(g=>g.parents.some(id=>(topology.partners.get(id)?.size||0)>1));
 const groupColors=new Map<string,string>();
 for(const group of familyGroups.filter(g=>g.parents.length===2).sort((a,b)=>a.key.localeCompare(b.key))){const used=new Set(familyGroups.filter(g=>groupColors.has(g.key)&&g.parents.some(id=>group.parents.includes(id))).map(g=>groupColors.get(g.key)));groupColors.set(group.key,colors.find(c=>!used.has(c))||colors[groupColors.size%colors.length]);}
 const familyColor=(key:string)=>groupColors.get(key)||'#4d667e';
 const parentReview=topology.siblings.filter(s=>!topology.parents.has(s.person)&&visible.has(s.person));
 const nameOf=(id:number)=>people.find(p=>p.id===id)?.name||'Parent';
 const pairLanes=new Map<number,number>();let pairIndex=0;
 for(const [person,list] of topology.partners)for(const partner of list){if(person>=partner||!visible.has(person)||!visible.has(partner))continue;const points=centers([person,partner]);if(points.length!==2)continue;const key=[person,partner].sort((a,b)=>a-b).join(':'),a=points[0],b=points[1],sameHouse=layout.find(person)===layout.find(partner),house=layout.find(person),slot=sameHouse?(pairLanes.get(house)||0):pairIndex%4,lane=Math.max(a.y,b.y)+20+slot*18;if(sameHouse)pairLanes.set(house,slot+1);
  const port={x:(a.x+b.x)/2,y:lane};pairPorts.set(key,port);const marriage=topology.explicitPartners.has(key);pairLines.push(<g key={key} className={`graph-edge ${marriage?'graph-edge-spouse':'family-parent-pair'}`} data-parent-pair={key}><path d={`M ${a.x} ${a.y} V ${lane} H ${b.x} V ${b.y}`}/><text className="family-pair-heart" x={port.x} y={lane-5}><title>{marriage?'Partners':'Co-parents; marriage not recorded'}</title>♥</text></g>);pairIndex++;
 }
 return <div className={`family-tree family-diagram family-view-${view}`} style={{'--family-node-height':`${layout.nodeHeight}px`} as CSSProperties}>
  <FamilySearch search={search} reveal={reveal}/>{searchError&&<p role="status">Additional search fields could not load. Name and relationship search remain available.</p>}
  <div className="family-diagram-tools">{details.size>0&&<button type="button" aria-pressed={reviewBirthDates} onClick={()=>setReviewBirthDates(value=>!value)}>Review missing birth dates</button>}{details.size>0&&<button type="button" aria-pressed={reviewDetails} onClick={()=>setReviewDetails(value=>!value)}>Review missing details</button>}{reviewBirthDates&&<span role="status">{[...visible].filter(id=>missingDetails.get(id)?.includes('Date of birth')).length} visible people without a saved birth date</span>}<button type="button" onClick={()=>{const el=viewport.current;if(el)setZoom(Math.max(.08,Math.min(1,(el.clientWidth-32)/layout.width,(el.clientHeight-32)/layout.height)));setFocus(root);}}>Fit family</button><button type="button" onClick={()=>{setZoom(1);setFocus(reference);}}>100%</button><button type="button" aria-label="Zoom out" onClick={()=>zoomAt(zoomValue.current/1.2)}>&minus;</button><button type="button" aria-label="Zoom in" onClick={()=>zoomAt(zoomValue.current*1.2)}>+</button><label>Zoom<input type="range" min="0.08" max="1.5" step="0.01" value={zoom} onChange={event=>zoomAt(Number(event.target.value))}/><output>{Math.round(zoom*100)}%</output></label><button type="button" onClick={()=>{setShowRecent(false);setShowAll(false);setExpanded(new Set([root,...Array.from(topology.parents.get(root)||[])]));setFocus(root);setFitRequest(n=>n+1);}}>Focus my family</button><span role="status">{visible.size} of {people.length} people</span></div>
  <div className="family-perspective-toolbar" role="group" aria-label="Relationship perspective"><MotherTongueSelect value={language} onChange={saveLanguage} disabled={saving}/>{languageError&&<span role="status">{languageError}</span>}<span>Relationships from <strong>{people.find(p=>p.id===reference)?.name||'You'}</strong></span>{reference!==root&&<><button type="button" onClick={()=>setReference(root)}>My view</button><span className="family-self-perspective">Your relationship to {people.find(p=>p.id===reference)?.name}: <strong>{perspective.get(root)}</strong></span></>}</div>
  {!!familyGroups.length&&<details className="family-parent-families"><summary>Parent families ({familyGroups.length})</summary><ul>{familyGroups.map(group=><li key={group.key} style={{borderColor:group.parents.length===1?'#65758a':familyColor(group.key)}}>{group.parents.map(nameOf).join(' + ')}{group.parents.length===1?' + parent not specified':''}<span>{group.children.length} {group.children.length===1?'child':'children'}</span></li>)}</ul></details>}
  {!!parentReview.length&&<details className="family-parent-families"><summary>Review parent pairs ({parentReview.length})</summary><p>A sibling link alone does not choose a mother in a multi-partner family.</p><div>{parentReview.map(s=><button type="button" key={s.person} onClick={()=>reveal(s.person)}>{nameOf(s.person)}</button>)}</div></details>}
  {latest&&<button type="button" className="family-latest-addition" aria-label={`Show latest addition: ${latest.name}`} onClick={()=>reveal(latest.id)}>Latest addition: {latest.name}</button>}
  {layout.issues&&<p role="status">Some parent links need review. No people have been removed.</p>}
  <FamilyInsights topology={topology} people={people} reveal={reveal}/>
  <div ref={viewport} className="family-diagram-viewport" aria-label="Family tree canvas" style={{overflowAnchor:'none'}} tabIndex={0}>
   <div style={{width:layout.width*zoom,height:layout.height*zoom,position:'relative',margin:'0 auto'}}><div ref={canvas} className="family-graph-canvas" style={{width:layout.width,height:layout.height,transform:`scale(${zoom})`,transformOrigin:'top left'}}>
    <svg className="family-graph-edges" width={layout.width} height={layout.height} aria-hidden="true"><defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>{pairLines}
    {layout.groups.flatMap(group=>{const sources=centers(group.parents);if(!sources.length)return [];const port=group.parents.length===2?pairPorts.get(group.key):undefined;const source=port||{x:sources.reduce((n,p)=>n+p.x,0)/sources.length,y:Math.max(...sources.map(p=>p.y))+24+Math.max(0,...group.parents.map(id=>topology.partners.get(id)?.size||0))*18};
     const rows=new Map<number,number[]>();for(const id of group.children){const y=layout.positions.get(id)!.y,list=rows.get(y)||[];list.push(id);rows.set(y,list);}
     return Array.from(rows).map(([y,children],rowIndex)=>{const xs=children.map(id=>layout.positions.get(id)!.x+layout.nodeWidth/2),level=layout.levels.get(layout.find(children[0]))||0,lane=layout.groupLanes.get(group.key+'|'+level)||0,bus=Math.max(source.y+20,y-40-lane*28),left=Math.min(source.x,...xs),right=Math.max(source.x,...xs),multiple=group.parents.some(id=>(topology.partners.get(id)?.size||0)>1),unknown=group.parents.length===1&&multiple,color=unknown?'#65758a':familyColor(group.key),arrowId=marker+'-'+group.key.replaceAll(':','-')+'-'+rowIndex;
      const label=unknown?'Other parent not specified':multiple?'Children with '+nameOf(group.parents.find(id=>(topology.partners.get(id)?.size||0)<=1)??group.parents[1]):'';
      const stem=(!port?sources.map(p=>`M ${p.x} ${p.y} V ${source.y} H ${source.x}`).join(' '):'')+` M ${source.x} ${source.y} V ${bus} M ${left} ${bus} H ${right}`;
      return <g key={`${group.key}-${rowIndex}`} className={`graph-edge family-child-group${unknown?' family-unknown-parent-group':''}`} data-parent-group={group.key} data-children={children.join(',')} data-route-lane={lane} style={{'--parent-family-color':color} as CSSProperties}><title>{unknown?'Other parent not specified':group.parents.map(nameOf).join(' and ')+': '+children.map(nameOf).join(', ')}</title><defs><marker id={arrowId} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" style={{fill:color,stroke:color,strokeWidth:0}}/></marker></defs><path className="family-edge-halo" d={stem}/><path className="family-child-stem" d={stem}/>{label&&<text className={unknown?'family-unassigned-label':'family-branch-label'} x={(Math.min(...xs)+Math.max(...xs))/2} y={bus-8}>{label.length>44?label.slice(0,41)+'…':label}</text>}{children.map((child,i)=><g key={child}><path className="family-edge-halo" d={`M ${xs[i]} ${bus} V ${y-1}`}/><path className={group.inferredChildren.has(child)?'family-inferred-parent-link':'family-child-drop'} data-child={child} d={`M ${xs[i]} ${bus} V ${y-1}`} markerEnd={`url(#${arrowId})`}/><circle className="family-child-junction" cx={xs[i]} cy={bus} r="3"/></g>)}</g>;
     });
    })}
    {topology.ancestry.filter(e=>visible.has(e.source)&&visible.has(e.target)).map((edge,i)=>{const a=centers([edge.source])[0],b=layout.positions.get(edge.target)!;return <g key={`ancestor-${i}`} className="graph-edge family-inferred-parent-link"><path d={`M ${a.x} ${a.y} V ${b.y-38} H ${b.x+layout.nodeWidth/2} V ${b.y-12}`} markerEnd={`url(#${marker})`}/><title>{edge.label}: intermediate parent not recorded</title></g>;})}
    {[...topology.other.map(edge=>({...edge,label:'Connection'})),...topology.siblings.filter(edge=>!topology.parents.has(edge.person)).map(edge=>({source:edge.anchor,target:edge.person,label:'Sibling: parents not recorded'}))].filter(edge=>visible.has(edge.source)&&visible.has(edge.target)).map((edge,i)=>{const a=layout.positions.get(edge.source)!,b=layout.positions.get(edge.target)!,ax=a.x+layout.nodeWidth/2,bx=b.x+layout.nodeWidth/2,lane=Math.min(a.y,b.y)-20;return <g key={`association-${i}`} className="graph-edge family-inferred-parent-link"><title>{edge.label}</title><path d={`M ${ax} ${a.y} V ${lane} H ${bx} V ${b.y}`}/></g>;})}
    </svg>
    {people.filter(person=>visible.has(person.id)).map(person=>{const point=layout.positions.get(person.id);if(!point)return null;const count=topology.children.get(person.id)?.size||0,gender=(person.gender||'').toLowerCase(),color=gender==='male'?'family-gender-male':gender==='female'?'family-gender-female':'family-gender-other';return <div key={person.id} className="family-graph-node" data-search-match={search.ids.has(person.id)?"true":undefined} data-search-selected={search.selected===person.id&&search.ids.has(person.id)?"true":undefined} data-family-person={person.id} data-family-reference={reference===person.id?"true":undefined} onClickCapture={event=>{const target=event.target as HTMLElement;if(target.closest('.person-avatar-link')){event.preventDefault();setReference(person.id);}else if(!target.closest('button,a,input,select,textarea,summary'))setReference(person.id);}} onKeyDownCapture={event=>{if((event.key==='Enter'||event.key===' ')&&!(event.target as HTMLElement).closest('button,a,input,select,textarea,summary'))setReference(person.id);}} data-family-self={person.self?'true':undefined} style={{left:point.x,top:point.y,width:layout.nodeWidth}}>{count?<button type="button" className={`family-branch-marker filled ${color}`} aria-label={`${expanded.has(person.id)?'Collapse':'Expand'} children of ${person.name}`} aria-expanded={expanded.has(person.id)} title={`${count} children`} onClick={()=>{setShowRecent(false);setShowAll(false);setExpanded(previous=>{const next=new Set(previous);if(next.has(person.id))next.delete(person.id);else next.add(person.id);return next;});setFocus(person.id);}}>{expanded.has(person.id)?'−':'+'}</button>:<span className={`family-branch-marker ${color}`} role="img" aria-label={`${person.name}: end of available branch`}/>}<div className="family-person-card">{reviewBirthDates&&!reviewDetails&&missingDetails.get(person.id)?.includes('Date of birth')&&<span className="family-missing-birth-date" role="img" aria-label={`${person.name}: birth date not recorded`} title="Birth date not recorded"/>}{reviewDetails&&missingDetails.has(person.id)&&<span className="family-missing-birth-date" role="img" aria-label={`${person.name}: missing ${missingDetails.get(person.id)?.join(', ')}`} title={`Missing ${missingDetails.get(person.id)?.join(', ')}`}/>} {renderPerson({...person,perspectiveLabel:perspective.get(person.id)})}</div></div>;})}
   </div></div>
  </div>
 </div>;
}
