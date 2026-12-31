import {useState} from 'react';
import {AddressContact, NetworkCircle, authenticatedRequest, fetchMyCircles} from '../lib/api';
import {familyRelationshipTypes} from '../lib/relationship-choices';

const types=[...familyRelationshipTypes,'Cousin','Relative','Friend','Colleague','Other'];
const key=(s:string)=>s.trim().toLowerCase();
export function suggestContact(c:AddressContact,circles:NetworkCircle[]){
  const labels=new Set([...(c.groups||[]),c.organization].filter(Boolean).map(key));
  const matches=circles.filter(group=>labels.has(key(group.name)));
  const relations=types.filter(t=>labels.has(key(t))||key(c.displayName)===key(t));
  const relationship=relations.length===1?relations[0]:relations.length?'':labels.has('friends')?'Friend':labels.has('family')?'Relative':c.organization?'Colleague':'';
  return {relationship,circleId:matches.length===1?String(matches[0].id):''};
}
type Choice={relationship:string;circleId:string;phone:string;email:string;selected:boolean};
type Row=Choice & {contact:AddressContact};
export default function ContactInvites({items,refresh}:{items:AddressContact[];refresh:()=>Promise<void>}){
  const [rows,setRows]=useState<Row[]>([]);
  const [circles,setCircles]=useState<NetworkCircle[]>([]);
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const available=items.filter(c=>!c.relationshipId&&(c.phones.length||c.emails.length));
  const selected=rows.filter(r=>r.selected);
  async function open(){
    setBusy(true);setStatus('');
    try{
      const groups=(await fetchMyCircles()).filter(g=>g.currentUserAdmin||g.ownedByCurrentUser);
      setCircles(groups);
      setRows(available.map(contact=>({contact,...suggestContact(contact,groups),phone:contact.phones[0]||'',email:contact.emails[0]||'',selected:false})));
    }catch{setStatus('Could not load your circles. Please try again.');}
    finally{setBusy(false);}
  }
  function change(id:number,patch:Partial<Choice>){
    setRows(old=>old.map(r=>r.contact.id===id?{...r,...patch}:r));
  }
  async function send(){
    setBusy(true);
    let completed=0;
    for(const row of selected){
      const {contact,phone,email,relationship,circleId}=row;
      try{
        await authenticatedRequest('/api/address-book/'+contact.id+'/relation',{method:'POST',body:JSON.stringify({
          consent:true,reviewedName:contact.displayName,phone:phone||null,email:email||null,relationship,circleId:circleId?Number(circleId):null
        })});
        completed++;
        setRows(old=>old.filter(r=>r.contact.id!==contact.id));
      }catch{break;}
    }
    setStatus(completed===selected.length?completed+' processed. Check Invitations for delivery status.':
      completed+' processed. Stopped at '+selected[completed].contact.displayName+'. Check your tree and contact details before retrying.');
    setReview(false);
    try{await refresh();}catch{setStatus(old=>old+' Refresh contacts to see changes.');}
    setBusy(false);
  }
  return <section aria-label="Contact invitations">
    {status&&<p role="status">{status}</p>}
    {!rows.length?available.length>0&&<button className="btn btn-primary" disabled={busy} onClick={()=>void open()}>Review and invite contacts</button>:
    <fieldset disabled={busy} style={{minWidth:0}}>
      <legend>{review?'Confirm invitations':'Choose up to 20 saved contacts'}</legend>
      <p>Each selected person will be added to your tree and any circle shown. New contacts get invitations using the selected details. Existing members may receive an app notification.</p>
      {!review&&<p>Suggestions use saved labels, names and organizations on this device. Check each one. Use search before opening to narrow the list.</p>}
      <div style={{maxHeight:'50vh',overflow:'auto'}}>
      {(review?selected:rows).map(({contact:c,selected:checked,relationship,circleId,phone,email})=>
        <div key={c.id} style={{padding:'12px 0',borderBottom:'1px solid #bbb',overflowWrap:'anywhere'}}>
          <label>{!review&&<input type="checkbox" checked={checked} disabled={!checked&&selected.length>=20} onChange={()=>change(c.id,{selected:!checked})}/>} <strong>{c.displayName}</strong></label>
          {review?<p>{relationship} · {circles.find(g=>String(g.id)===circleId)?.name||'Tree only'} · {[phone,email].filter(Boolean).join(' · ')}</p>:
          <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
            <label>Relationship <select value={relationship} onChange={e=>change(c.id,{relationship:e.target.value})}><option value="">Choose</option>{types.map(t=><option key={t}>{t}</option>)}</select></label>
            <label>Circle <select value={circleId} onChange={e=>change(c.id,{circleId:e.target.value})}><option value="">Tree only</option>{circles.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
            {c.phones.length>0&&<label>SMS <select value={phone} onChange={e=>change(c.id,{phone:e.target.value})}><option value="">Skip</option>{c.phones.map(p=><option key={p}>{p}</option>)}</select></label>}
            {c.emails.length>0&&<label>Email <select value={email} onChange={e=>change(c.id,{email:e.target.value})}><option value="">Skip</option>{c.emails.map(p=><option key={p}>{p}</option>)}</select></label>}
          </div>}
        </div>)}
      </div>
      {review?<button className="btn btn-primary" onClick={()=>void send()}>Confirm and invite ({selected.length})</button>:
      <button className="btn btn-primary" disabled={!selected.length||selected.some(r=>!r.relationship||!(r.phone||r.email))} onClick={()=>{setReview(true);setStatus('');}}>Review selected ({selected.length})</button>}
      <button className="btn btn-secondary" onClick={()=>review?setReview(false):setRows([])}>{review?'Back':'Cancel'}</button>
    </fieldset>}
  </section>;
}
