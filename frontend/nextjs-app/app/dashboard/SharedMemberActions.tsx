import Link from 'next/link';
import './shared-member-actions.css';
import {useState} from 'react';
import {authenticatedRequest,fetchMyCircles,type NetworkCircle} from '../lib/api';

type Dates={birth:string|null;anniversary:string|null;remembrance:string|null};
type Props={onDatesSaved:()=>void;owner:number;person:number;relationship?:number;viewer:number;name:string};

export default function SharedMemberActions({onDatesSaved,owner,person,relationship,viewer,name}:Props){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [dates,setDates]=useState<Dates>(),[circles,setCircles]=useState<NetworkCircle[]>();
 const [circle,setCircle]=useState('');
 const base='/api/network/shared-trees/'+owner;
 const path=base+'/relationships/'+relationship+'/dates';
 async function perform(work:()=>Promise<void>){
  setError('');setNotice('');setBusy(true);
  try{await work();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="shared-node-actions">
  <Link className="btn btn-secondary" href={`/people/${person}?treeOwnerId=${owner}`}>Full profile</Link>
  {relationship!=null&&<button className="btn btn-secondary" disabled={busy} aria-expanded={!!dates} onClick={()=>{
   if(dates){setDates(undefined);return;}
   setCircles(undefined);
   void perform(async()=>setDates(await authenticatedRequest<Dates>(path)));
  }}>Quick edit</button>}
  {viewer!==person&&<button className="btn btn-secondary" disabled={busy} aria-expanded={!!circles} onClick={()=>{
   if(circles){setCircles(undefined);return;}
   setDates(undefined);setCircle('');
   void perform(async()=>setCircles((await fetchMyCircles()).filter((c:NetworkCircle)=>
    (c.currentUserAdmin||c.ownedByCurrentUser)&&!c.members.some(m=>m.person.id===person))));
  }}>+ Circle</button>}
  {dates&&<form aria-label="Edit shared dates" onSubmit={e=>{
   e.preventDefault();
   const fields=new FormData(e.currentTarget);
   void perform(async()=>{
    await authenticatedRequest(path,{method:'PUT',body:JSON.stringify({previous:dates,dates:Object.fromEntries(fields)})});
    onDatesSaved();setNotice('Tree dates saved. Reopen Calendar to see updates.');setDates(undefined);
   });
  }}>
   <strong>{name}</strong>
   <p>These dates appear in the calendars of tree members who can see this person.</p>
   {([['birth','Birthday'],['anniversary','Anniversary'],['remembrance','Remembrance date']] as const).map(([key,label])=>
    <label key={key}>{label}<input disabled={busy} type="date" name={key} defaultValue={dates[key]??''}/></label>)}
   <button className="btn btn-primary" disabled={busy}>Save tree dates</button>
  </form>}
  {circles&&(circles.length?<form aria-label="Add to circle" onSubmit={e=>{
   e.preventDefault();
   if(circle)void perform(async()=>{
    await authenticatedRequest(base+'/people/'+person+'/circles/'+circle,{method:'POST'});
    setNotice('Added to circle.');setCircles(undefined);
   });
  }}>
   <label>Choose a circle<select required value={circle} onChange={e=>setCircle(e.target.value)}>
    <option value="">Select a circle</option>
    {circles.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
   </select></label>
   <button disabled={busy||!circle} className="btn btn-primary">Add {name} to circle</button>
  </form>:<p>No other circles you manage are available.</p>)}
  {busy&&<span role="status">Working…</span>}
  {notice&&<p role="status">{notice}</p>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
