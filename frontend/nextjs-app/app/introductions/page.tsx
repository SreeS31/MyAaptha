'use client';

import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ApiError,authenticatedRequest as api} from '../lib/api';
import s from './page.module.css';

type Member={id:number;name:string};
type Path={cursor:number;via:Member;person:Member};
type Page={paths:Path[];next:number|null};
type Invite={id:string;person:Member;via:string|null;purpose:string;incoming:boolean;accepted:boolean};
type Home={enabled:boolean;ready:boolean;invitations:Invite[]};
const base='/api/introductions';
const reasons=['Work question','Career guidance','Shared interest','Reconnect'];

export default function Introductions(){
 const [home,setHome]=useState<Home>();
 const [people,setPeople]=useState<Path[]>([]);
 const [next,setNext]=useState<number|null>(null);
 const [filter,setFilter]=useState('');
 const [selected,setSelected]=useState<Path>();
 const [purpose,setPurpose]=useState(reasons[0]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const generation=useRef(0);
 const reload=useCallback(async()=>{
  const run=++generation.current;
  setBusy(true);setError('');setSelected(undefined);setPeople([]);setNext(null);setHome(undefined);
  try{
   const data=await api<Home>(base,{cache:'no-store'});
   if(run!==generation.current)return;
   setHome(data);
   if(data.enabled&&data.ready){
    const page=await api<Page>(base+'/people',{cache:'no-store'});
    if(run!==generation.current)return;
    setPeople(page.paths);setNext(page.next);
   }
  }catch{if(run===generation.current)setError('Could not load introductions. Please refresh.');}
  finally{if(run===generation.current)setBusy(false);}
 },[]);
 useEffect(()=>{
  void reload();
  return ()=>{generation.current++;};
 },[reload]);

 async function more(){
  if(busy||next==null)return;
  setBusy(true);setError('');
  try{
   const page=await api<Page>(base+'/people?after='+next,{cache:'no-store'});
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
 const visible=people.filter(p=>[p.person.name,p.via.name].some(name=>name.toLocaleLowerCase().includes(query)));
 return <main className={'container '+s.page}>
  <header className={s.row}><h1>Introductions</h1><button disabled={busy} onClick={()=>void reload()}>Refresh</button></header>
  <section className={s.banner}>
   <h2>Meet friends of people you know</h2>
   <p>Start with a friend or colleague you’ve both saved in MyAaptha. Only their public Friend links are shown. All three members must opt in.</p>
   <p>Opting in lets others discover your name and your public Friend links through these connections. Introductions never display phone numbers or email addresses.</p>
   {home&&!home.ready&&<p>Enable “Let people find my profile” and “Show shared connections” in <Link href="/settings#discovery">Discovery settings</Link>, then return here.</p>}
   {home&&<div className={s.row}>
    <button className={s.primary} disabled={busy||(!home.enabled&&!home.ready)} onClick={()=>void act('/preference',{enabled:!home.enabled},home.enabled?'Introductions turned off.':'Introductions enabled.')}>
     {home.enabled?'Turn off introductions':'Enable introductions'}
    </button>
    <Link href="/discover">Find a friend or colleague</Link>
   </div>}
   <small>Turning off removes pending requests involving you. Accepted chats remain available. You can block a member from Messages.</small>
  </section>
  {busy&&<p role="status">Updating introductions…</p>}
  {error&&<p role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {home&&<section aria-label="Introduction requests">
   <h2>Requests and chats</h2>
   {!home.invitations.length&&<p>No requests or accepted introductions yet.</p>}
   {home.invitations.map(i=><article key={i.id} className={s.row}>
    <div><strong>{i.person.name}</strong><small>{i.purpose}{i.via?' · Through '+i.via:''}</small></div>
    {i.accepted?<Link href={`/messages?person=${i.person.id}`}>Open chat</Link>:i.incoming?
     <div className={s.buttons}>
      <button disabled={busy} className={s.primary} onClick={()=>void act('/'+i.id+'/decision',{accept:true},'Accepted. You can now message each other.')}>Accept chat</button>
      <button disabled={busy} onClick={()=>void act('/'+i.id+'/decision',{accept:false},'Request declined.')}>Decline</button>
     </div>:<span>Request sent</span>}
   </article>)}
  </section>}
  {home?.enabled&&home.ready&&<section aria-label="Friends of connections">
   <h2>People you could meet</h2>
   <p>Choose a reason to request a chat. The other person sees your name, the mutual connection and your reason. They decide whether to accept.</p>
   <input type="search" aria-label="Filter by person or mutual connection" placeholder="Filter by name or mutual connection" value={filter} onChange={e=>{setFilter(e.target.value);setSelected(undefined);}}/>
   {!busy&&!visible.length&&<p>{query?'No matches among loaded people.':'No eligible friends to show yet.'}</p>}
   {visible.map(p=><article key={p.cursor} className={s.row}>
    <div><strong>{p.person.name}</strong><small>Through {p.via.name}</small></div>
    {selected?.cursor===p.cursor?<div className={s.buttons}>
     <select aria-label="Reason for introduction" value={purpose} onChange={e=>setPurpose(e.target.value)}>{reasons.map(r=><option key={r}>{r}</option>)}</select>
     <button disabled={busy} className={s.primary} onClick={()=>void act('',{personId:p.person.id,viaId:p.via.id,purpose},'Request sent. Check here for acceptance.')}>Send request</button>
     <button disabled={busy} onClick={()=>setSelected(undefined)}>Cancel</button>
    </div>:<button disabled={busy} onClick={()=>{setPurpose(reasons[0]);setSelected(p);}}>Request chat</button>}
   </article>)}
   {next!=null&&<button disabled={busy} onClick={()=>void more()}>Load more people</button>}
  </section>}
 </main>;
}
