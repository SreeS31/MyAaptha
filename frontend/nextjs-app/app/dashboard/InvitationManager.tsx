import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {phrases,shortcut} from '../components/voiceShortcuts';
import {useMemo,useState} from 'react';
import type {NetworkCircle,NetworkPerson,NetworkRelationship} from '../lib/api';
import {useVoice} from '../myaaptha-ai/useVoice';
import './invitation-manager.css';

type Props={
  relationships:NetworkRelationship[];
  circles:NetworkCircle[];
  viewer:number;
  onReveal?:(id:number)=>void;
  refresh:()=>Promise<void>;
};
type Entry={name:string; joined:boolean; groups:Set<string>};

export default function InvitationManager({relationships,circles,viewer,refresh,onReveal}:Props){
  const treeIds=useMemo(()=>new Set(relationships.map(row=>row.person.id)),[relationships]);
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [joined,setJoined]=useState(false);
  const [limit,setLimit]=useState(15);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const voice=useVoice();
  const router=useRouter();
  function handleSpeech(text:string){
    const action=shortcut(text,voice.language);
    voice.cancel();
    if(action===4||action===5){
      setJoined(action===5);search('');
      setMessage(action===5?'Showing joined members.':'Showing pending invitations.');
    }else if(action===6)router.push('/relationship-tree?view=shared');
    else if(action===7)router.push('/contacts');
    else search(text);
  }
  const people=useMemo(()=>{
    const entries=new Map<number,Entry>();
    function include(person:NetworkPerson,group:string){
      if(person.id===viewer||person.identityType==='MANAGED'||!['ACTIVE','INVITED'].includes(person.accountStatus))return;
      const entry=entries.get(person.id)??{name:person.displayName,joined:false,groups:new Set<string>()};
      entry.joined ||= person.accountStatus==='ACTIVE';
      entry.groups.add(group);
      entries.set(person.id,entry);
    }
    for(const row of relationships)include(row.person,row.type);
    for(const circle of circles)if(circle.currentUserAdmin||circle.ownedByCurrentUser){
      for(const member of circle.members)include(member.person,circle.name);
    }
    return Array.from(entries).sort(([,a],[,b])=>a.name.localeCompare(b.name));
  },[relationships,circles,viewer]);
  const active=people.filter(([,entry])=>entry.joined).length;
  const pending=people.length-active;
  const term=query.trim().toLowerCase();
  const results=people.filter(([,entry])=>entry.joined===joined&&
    [entry.name,...entry.groups].some(value=>value.toLowerCase().includes(term)));
  function search(text:string){setQuery(text);setLimit(15);}
  async function update(){
    setBusy(true);setMessage('');
    try{await refresh();setMessage('Membership updated.');}
    catch{setMessage('Could not refresh. Please try again.');}
    finally{setBusy(false);}
  }
  return <section className="invite-manager" aria-label="Invitation management">
    <button type="button" className="invite-summary" aria-expanded={open} onClick={()=>{
      if(open)voice.cancel();
      else setJoined(!pending);
      setOpen(!open);search('');setMessage('');
    }}>Invitations <span>{pending} pending &middot; {active} joined</span></button>
    {open&&<>
      <p>People in your relationships and circles you manage. Pending means they have not joined yet. It does not confirm message delivery.</p>
      <div className="invite-tools">
        <button type="button" aria-pressed={!joined} onClick={()=>{setJoined(false);setLimit(15);}}>Pending ({pending})</button>
        <button type="button" aria-pressed={joined} onClick={()=>{setJoined(true);setLimit(15);}}>Joined ({active})</button>
        <button type="button" disabled={busy} onClick={()=>void update()}>{busy?'Refreshing...':'Refresh status'}</button>
      </div>
      <div className="invite-tools">
        <input type="search" aria-label="Find an invitation" placeholder="Name, relationship or circle" value={query} onChange={e=>search(e.target.value)}/>
        {voice.supported&&<>
          <select aria-label="Invitation voice language" value={voice.language} disabled={voice.listening} onChange={e=>voice.setLanguage(e.target.value)}>
            <option value="">Device language</option>
            {Object.entries({'en-IN':'English','te-IN':'Telugu','hi-IN':'Hindi','ta-IN':'Tamil','kn-IN':'Kannada','ml-IN':'Malayalam','mr-IN':'Marathi','bn-IN':'Bengali','gu-IN':'Gujarati','pa-IN':'Punjabi','ur-IN':'Urdu'}).map(([code,label])=><option key={code} value={code}>{label}</option>)}
          </select>
          <button type="button" onClick={()=>{setMessage('');if(voice.listening)voice.cancel();else voice.start(handleSpeech,setMessage);}}>{voice.listening?'Stop listening':'Speak a name'}</button>
        </>}
      </div>
      {voice.supported&&<p>Say a name or try {phrases(voice.language).slice(4).map(word=>'“'+word+'”').join(', ')}. Your browser may process audio online.</p>}
      <p role="status">{message||(!results.length?(term?'No matching people in this list.':joined?'No joined members yet.':'No pending invitations.'):'')}</p>
      <ul>{results.slice(0,limit).map(([id,entry])=><li key={id}>
        {treeIds.has(id)&&(onReveal?
          <button type="button" aria-label={`Show ${entry.name} in tree`} onClick={()=>{voice.cancel();setOpen(false);onReveal(id);}}>Show in tree</button>:
          <Link aria-label={`Show ${entry.name} in tree`} href={`/relationship-tree?view=tree&person=${id}`}>Show in tree</Link>)}
        <div><strong>{entry.name}</strong><div>{[...entry.groups].join(' / ')}</div></div>
        <span>{joined?'Joined':'Pending'}</span>
      </li>)}</ul>
      {results.length>limit&&<button type="button" onClick={()=>setLimit(limit+15)}>Show more people</button>}
      <div className="invite-tools">
        <Link href="/relationship-tree?view=shared">See trees I belong to</Link>
        <Link href="/contacts">Choose contacts to add</Link>
      </div>
      <p>Choose contacts from your phone, Google or Microsoft. Review them before importing. Saving a private contact alone does not send an invitation.</p>
    </>}
  </section>;
}
