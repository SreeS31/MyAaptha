import Link from 'next/link';
import {useEffect,useState} from 'react';
import {authenticatedRequest} from '../lib/api';
import {useVoice} from '../myaaptha-ai/useVoice';
import {normalizeVoice,shortcuts} from '../components/voiceShortcuts';
import './membership-inbox.css';

type Membership={kind:'TREE'|'CIRCLE'|'GROUP';id:number;label:string;owner:string;addedBy:string|null};
const kinds={TREE:'Tree',CIRCLE:'Circle',GROUP:'Group'};

export default function MembershipInbox(){
 const [items,setItems]=useState<Membership[]>();
 const [query,search]=useState('');
 const [limit,setLimit]=useState(4);
 const [revision,refresh]=useState(0);
 const [failed,setFailed]=useState(false);
 const [notice,setNotice]=useState('');
 const voice=useVoice();
 useEffect(()=>{
  let active=true;
  setFailed(false);
  authenticatedRequest<Membership[]>('/api/network/shared-trees/memberships').then(rows=>{
   if(active&&Array.isArray(rows))setItems(rows);
  }).catch(()=>{if(active)setFailed(true);});
  return ()=>{active=false;};
 },[revision]);
 function filter(value:string){search(value);setLimit(4);}
 if(failed)return <button type="button" onClick={()=>refresh(n=>n+1)}>Retry loading who added me</button>;
 if(!items)return null;
 if(!items.length)return <details className="member-inbox">
  <summary>Looking for a tree, circle or group invitation?</summary>
  <p>Check that you signed in with the mobile number or email that received the invitation. Ask the inviter to check the contact if the membership is missing.</p>
  <button type="button" onClick={()=>refresh(n=>n+1)}>Check memberships again</button>
 </details>;
 const term=normalizeVoice(query);
 const results=items.filter(item=>normalizeVoice([kinds[item.kind],item.label,item.owner,item.addedBy].join(' ')).includes(term));
 return <section className="member-inbox" aria-label="Who added me">
  <header><h2>Who added me</h2><button type="button" onClick={()=>refresh(n=>n+1)}>Refresh memberships</button></header>
  <p>These are your current memberships. Older entries may only show the owner.</p>
  <div className="member-tools">
   <input type="search" aria-label="Find a membership" placeholder="Search by person, tree, circle or group" value={query} onChange={e=>filter(e.target.value)}/>
   {voice.supported&&<>
    <select aria-label="Membership voice language" disabled={voice.listening} value={voice.language} onChange={e=>voice.setLanguage(e.target.value)}>
     <option value="">Device language</option>
     {Object.entries(shortcuts).map(([code,list])=><option key={code} value={code}>{list[0]}</option>)}
    </select>
    <button type="button" onClick={()=>{
     setNotice('');
     if(voice.listening)voice.cancel();
     else voice.start(text=>{voice.cancel();filter(normalizeVoice(text));},setNotice);
    }}>{voice.listening?'Stop listening':'Speak a membership name'}</button>
   </>}
   {query&&<button type="button" onClick={()=>filter('')}>Clear filter</button>}
  </div>
  {voice.supported&&<small>Your browser may process voice searches online.</small>}
  {notice&&<p role="alert">{notice}</p>}
  {!results.length&&<p>No matches. Try another name.</p>}
  <ul>{results.slice(0,limit).map(item=><li key={item.kind+item.id}>
   <div><strong>{item.kind==='TREE'?item.owner+' · Relationship tree':kinds[item.kind]+' · '+item.label}</strong>
    <div>{item.addedBy?'Added by '+item.addedBy:'Owner: '+item.owner}
    {item.kind!=='TREE'&&item.addedBy&&item.addedBy!==item.owner&&' · Owner: '+item.owner}</div></div>
   <Link prefetch={false} href={item.kind==='TREE'?`/relationship-tree?view=shared&owner=${item.id}`:`/circles?circle=${item.id}`}>Open {kinds[item.kind].toLowerCase()}</Link>
  </li>)}</ul>
  {results.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+10)}>Show more ({results.length-limit})</button>}
 </section>;
}
