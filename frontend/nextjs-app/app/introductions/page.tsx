'use client';

import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ApiError,authenticatedRequest as api} from '../lib/api';
import s from './page.module.css';

type Member={id:number;name:string};
type Path={cursor:number;via:Member;person:Member;category:'Friend'|'Relative'};
type Page={paths:Path[];next:number|null};
type Invite={id:string;person:Member;via:string|null;purpose:string;incoming:boolean;accepted:boolean};
type Home={enabled:boolean;ready:boolean;network:boolean;invitations:Invite[]};
const base='/api/introductions';
const reasons=['Work question','Career guidance','Shared interest','Reconnect'];

export default function Introductions(){
 const [home,setHome]=useState<Home>();
 const [people,setPeople]=useState<Path[]>([]);
 const [next,setNext]=useState<number|null>(null);
 const [filter,setFilter]=useState('');
 const [selected,setSelected]=useState<Path>();
 const [via,setVia]=useState<Member>();
 const [candidate,setCandidate]=useState<Member>();
 const [category,setCategory]=useState('All');
 const [purpose,setPurpose]=useState(reasons[0]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const generation=useRef(0);
 const reload=useCallback(async()=>{
  const run=++generation.current;
  setBusy(true);setError('');setSelected(undefined);setPeople([]);setNext(null);setHome(undefined);setCandidate(undefined);
  try{
   const data=await api<Home>(base,{cache:'no-store'});
   if(run!==generation.current)return;
   setHome(data);
   if(data.enabled&&data.ready){
    const id=Number(new URLSearchParams(window.location.search).get('connect'));
    if(data.network&&id>0&&!data.invitations.some(i=>i.person.id===id)){
     try{
      const member=await api<Member>(base+'/candidate/'+id,{cache:'no-store'});
      if(run===generation.current)setCandidate(member);
     }catch{if(run===generation.current)setError('This member is unavailable for a direct connection.');}
    }
    const page=await api<Page>(base+'/people'+(via?'?via='+via.id:''),{cache:'no-store'});
    if(run!==generation.current)return;
    setPeople(page.paths);setNext(page.next);
   }
  }catch{if(run===generation.current)setError('Could not load introductions. Please refresh.');}
  finally{if(run===generation.current)setBusy(false);}
 },[via]);
 useEffect(()=>{
  void reload();
  return ()=>{generation.current++;};
 },[reload]);

 async function more(){
  if(busy||next==null)return;
  setBusy(true);setError('');
  try{
   const page=await api<Page>(base+'/people?after='+next+(via?'&via='+via.id:''),{cache:'no-store'});
   setPeople(old=>[...old,...page.paths]);setNext(page.next);
  }catch{setError('Could not load more people. Please try again.');}
  finally{setBusy(false);}
 }

 async function act(path:string,body:object,message:string){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   await api<void>(base+path,{method:path==='/preference'?'PUT':'POST',body:JSON.stringify(body)});
   setNotice(message);await reload();
  }catch(e){
   setBusy(false);
   setError(e instanceof ApiError&&e.status===429?'Daily limit reached. Try again tomorrow.':'This action is unavailable. Refresh to check the latest permissions.');
  }
 }
 const query=filter.trim().toLocaleLowerCase();
 const visible=people.filter(p=>(category==='All'||p.category===category)&&[p.person.name,p.via.name].some(name=>name.toLocaleLowerCase().includes(query)));
 function browse(member?:Member){
  setFilter('');setCategory('All');setVia(member);setNotice('');
 }
 return <main className={'container '+s.page}>
  <header className={s.row}><h1>Introductions</h1><button disabled={busy} onClick={()=>void reload()}>Refresh</button></header>
  <section className={s.banner}>
   <h2>Build your network</h2>
   <p>Find someone you know and select Connect. After they accept, you can message each other and browse the friends and relatives they share.</p>
   <p>Enable networking to receive direct requests and show your name and public Friend and family links to eligible connections. Family links appear only as “Relative” when all three members opt in. Phone numbers and emails stay hidden here.</p>
   {home&&!home.ready&&<p>Enable “Let people find my profile” and “Show shared connections” in <Link href="/settings#discovery">Discovery settings</Link>, then return here.</p>}
   {home&&<div className={s.row}>
    <button className={s.primary} disabled={busy||(!home.enabled&&!home.ready)} onClick={()=>void act('/preference',{enabled:!home.enabled,network:!home.enabled},home.enabled?'Introductions turned off.':'Introductions enabled.')}>
     {home.enabled?'Turn off introductions':'Enable introductions'}
    </button>
    {home.enabled&&home.ready&&<button disabled={busy} onClick={()=>void act('/preference',{enabled:true,network:!home.network},home.network?'Direct requests and family sharing off.':'Networking enabled.')}>{home.network?'Use friends-only introductions':'Enable networking'}</button>}
    <Link href="/discover">Find a friend or colleague</Link>
   </div>}
   <small>Turning off removes pending requests involving you. Accepted chats remain available. You can block a member from Messages.</small>
  </section>
  {busy&&<p role="status">Updating introductions…</p>}
  {error&&<p role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {candidate&&<section aria-label="Direct connection">
   <h2>Connect with {candidate.name}</h2>
   <p>They will see your name and reason. You can message after acceptance.</p>
   <div className={s.buttons}>
    <select aria-label="Connection reason" value={purpose} onChange={e=>setPurpose(e.target.value)}>{reasons.map(r=><option key={r}>{r}</option>)}</select>
    <button className={s.primary} disabled={busy} onClick={()=>void act('',{viaId:0,personId:candidate.id,purpose},'Connection request sent.')}>Send connection request</button>
    <button disabled={busy} onClick={()=>{setCandidate(undefined);window.history.replaceState(null,'','/introductions');}}>Cancel</button>
   </div>
  </section>}
  {home&&<section aria-label="Introduction requests">
   <h2>Requests and chats</h2>
   {!home.invitations.length&&<p>No requests or accepted introductions yet.</p>}
   {home.invitations.map(i=><article key={i.id} className={s.row}>
    <div><strong>{i.person.name}</strong><small>{i.purpose}{i.via?' · Through '+i.via:''}</small></div>
    {i.accepted?<div className={s.buttons}><Link href={`/messages?person=${i.person.id}`}>Message</Link>
     {home.network&&home.ready&&<button disabled={busy} onClick={()=>browse(i.person)}>View friends &amp; relatives</button>}</div>:i.incoming?
     <div className={s.buttons}>
      <button disabled={busy} className={s.primary} onClick={()=>void act('/'+i.id+'/decision',{accept:true},'Connected. You can now message each other.')}>Accept connection</button>
      <button disabled={busy} onClick={()=>void act('/'+i.id+'/decision',{accept:false},'Request declined.')}>Decline</button>
     </div>:<span>Request sent</span>}
   </article>)}
  </section>}
  {home?.enabled&&home.ready&&<section aria-label="Friends of connections">
   <h2>{via?'Shared by '+via.name:'People you could meet'}</h2>
   <div className={s.buttons}>
    {via&&<button disabled={busy} onClick={()=>browse()}>All connections</button>}
    {['All','Friend','Relative'].map(c=><button key={c} aria-pressed={category===c} onClick={()=>{setCategory(c);setSelected(undefined);}}>{c==='All'?c:c+'s'}</button>)}
   </div>
   <p>Choose a reason to request a chat. The other person sees your name, the mutual connection and your reason. They decide whether to accept.</p>
   <input type="search" aria-label="Filter by person or mutual connection" placeholder="Filter by name or mutual connection" value={filter} onChange={e=>{setFilter(e.target.value);setSelected(undefined);}}/>
   {!busy&&!visible.length&&<p>{query?'No matches among loaded people.':'No eligible friends to show yet.'}</p>}
   {visible.map(p=><article key={p.cursor} className={s.row}>
    <div><strong>{p.person.name}</strong><small>{p.category} · Through {p.via.name}</small></div>
    {selected?.cursor===p.cursor?<div className={s.buttons}>
     <select aria-label="Reason for introduction" value={purpose} onChange={e=>setPurpose(e.target.value)}>{reasons.map(r=><option key={r}>{r}</option>)}</select>
     <button disabled={busy} className={s.primary} onClick={()=>void act('',{personId:p.person.id,viaId:p.via.id,purpose},'Request sent. Check here for acceptance.')}>Send request</button>
     <button disabled={busy} onClick={()=>setSelected(undefined)}>Cancel</button>
    </div>:<button disabled={busy} onClick={()=>{setPurpose(reasons[0]);setSelected(p);}}>Connect</button>}
   </article>)}
   {next!=null&&<button disabled={busy} onClick={()=>void more()}>Load more people</button>}
  </section>}
 </main>;
}
