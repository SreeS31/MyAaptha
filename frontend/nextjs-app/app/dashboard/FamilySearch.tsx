'use client';
import {useEffect,useMemo,useState} from 'react';
import type {FamilyPerson} from '../lib/family-layout';
import {matchesFamilySearch,type FamilySearchDetail} from '../lib/family-search';
import './family-search.css';
import TreeVoice,{type TreeControls} from './TreeVoice';
export function useFamilySearch(people:FamilyPerson[],perspective:Map<number,string>,details:Map<number,FamilySearchDetail>,localized=perspective){
 const [query,setQuery]=useState(''),[selected,setSelected]=useState<number|null>(null);
 const [today,setToday]=useState(()=>new Date());
 const active=!!query.trim();
 useEffect(()=>{
  if(!active)return;
  let timer:number;
  function refresh(){
   window.clearTimeout(timer);
   const now=new Date();
   setToday(now);
   const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
   timer=window.setTimeout(refresh,midnight.getTime()-now.getTime()+50);
  }
  refresh();
  document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
 },[active]);
 const findMatches=(query:string)=>query.trim()?people.filter(p=>matchesFamilySearch({...p,perspectiveLabel:[perspective.get(p.id),localized.get(p.id)].filter(Boolean).join(' ')},query,details.get(p.id),today)):[];
 const matches=useMemo(()=>findMatches(query),[people,perspective,query,details,localized,today]);
 const ids=useMemo(()=>new Set(matches.map(p=>p.id)),[matches]);
 return {query,findMatches,setQuery:(value:string)=>{setQuery(value);setSelected(null);},selected,setSelected,matches,ids};
}
export function FamilySearch({search,reveal,controls}:{controls:TreeControls;search:ReturnType<typeof useFamilySearch>;reveal:(id:number)=>void}){
 const index=search.matches.findIndex(p=>p.id===search.selected);
 function choose(id:number){search.setSelected(id);reveal(id);}
 function step(delta:number){if(search.matches.length)choose(search.matches[index<0?(delta>0?0:search.matches.length-1):(index+delta+search.matches.length)%search.matches.length].id);}
 function spokenSearch(value:string){
  search.setQuery(value);
  const first=search.findMatches(value)[0];
  if(first)choose(first.id);
 }
 return <div className="family-keyword-search">
  <TreeVoice controls={controls} find={spokenSearch} step={step} clear={()=>search.setQuery('')}/>
  <div className="family-keyword-row"><input type="search" value={search.query} aria-label="Search tree keywords" placeholder="Name, place, gender, profession, relation..." onChange={e=>search.setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();step(e.shiftKey?-1:1);}if(e.key==='Escape')search.setQuery('');}}/>{search.query&&<><span role="status">{search.matches.length} matches{index>=0?` · ${index+1} selected`:''}</span><button type="button" disabled={!search.matches.length} onClick={()=>step(-1)} aria-label="Previous match">Previous</button><button type="button" disabled={!search.matches.length} onClick={()=>step(1)} aria-label="Next match">Next</button><button type="button" onClick={()=>search.setQuery('')}>Clear</button></>}</div><details><summary>Search options</summary><p>Combine keywords or use name:, surname:, place:, gender:, profession:, relation:, age:30-50 or age:&gt;=60. Use quotes for phrases. Amber = match; purple = selected. Search uses saved, accessible information only.</p></details>{search.query&&<details className="family-keyword-results"><summary>Matching people ({search.matches.length})</summary><div>{search.matches.slice(0,50).map(p=><button type="button" key={p.id} aria-pressed={search.selected===p.id} onClick={()=>choose(p.id)}>{p.name}</button>)}</div>{search.matches.length>50&&<p>First 50 listed. Use Next/Previous to visit every match.</p>}</details>}</div>;
}
