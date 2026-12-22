'use client';
import {useMemo,useState} from 'react';
import {authenticatedRequest} from '../lib/api';
import type {SharedTree} from '../lib/shared-trees';
import {localDateInputValue} from '../lib/date-input';

export default function SharedTreeAddRelationship({tree,viewer,anchorId,onSaved,onCancel}:{tree:SharedTree;viewer:number;anchorId?:number;onSaved:()=>Promise<void>;onCancel:()=>void}){
 const [anchor,setAnchor]=useState(anchorId||viewer),[type,setType]=useState(''),[identity,setIdentity]=useState('ACCOUNT'),[category,setCategory]=useState('OTHER'),[gender,setGender]=useState(''),[parent,setParent]=useState(''),[unknown,setUnknown]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const people=useMemo(()=>[tree.owner,...tree.nodes.map(n=>n.person)].filter((p,i,a)=>a.findIndex(v=>v.id===p.id)===i),[tree]);
 const partners=tree.parentOptions?tree.parentOptions[String(anchor)]||[]:tree.edges.filter(e=>e.kind==='PARTNER'&&(e.from===anchor||e.to===anchor)).map(e=>e.from===anchor?e.to:e.from).filter((id,i,a)=>a.indexOf(id)===i);
 const child=['Son','Daughter'].includes(type);
 return <form className="shared-add-form" aria-label="Add relationship to shared tree" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');const data=new FormData(e.currentTarget);try{await authenticatedRequest(`/api/network/shared-trees/${tree.owner.id}/relationships`,{method:'POST',body:JSON.stringify({invitationOnly:data.get('contactPrivacy')==='invite',fullName:String(data.get('fullName')||'').trim(),phoneNumber:String(data.get('phoneNumber')||'').trim()||undefined,email:String(data.get('email')||'').trim()||undefined,type,relativeToUserId:anchor,visibilityScope:String(data.get('visibilityScope')),identityType:identity,managedCategory:identity==='MANAGED'?category:undefined,gender:gender||undefined,dateOfBirth:String(data.get('dateOfBirth')||'')||undefined,coParentUserId:child&&!unknown?(parent?Number(parent):partners.length===1?partners[0]:undefined):undefined,otherParentUnknown:child?unknown:undefined})});await onSaved();onCancel();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
 <header><h3>Add to {tree.owner.displayName}’s tree</h3><button type="button" aria-label="Close add relationship" disabled={busy} onClick={onCancel}>×</button></header>
 <p>New relationships appear in this shared tree. Existing relationships remain unchanged. Phone and email stay private.</p>
 {error&&<p role="alert">{error}</p>}<fieldset disabled={busy}><div className="shared-add-fields">
 <label>Relationship to<select required value={anchor} onChange={e=>{setAnchor(Number(e.target.value));setParent('');setUnknown(false);}}>{people.map(p=><option key={p.id} value={p.id}>{p.displayName}{p.id===viewer?' (You)':''}</option>)}</select></label>
 <label>Relationship<select required value={type} onChange={e=>{setType(e.target.value);setParent('');setUnknown(false);}}><option value="">Choose relationship</option>{['Father','Mother','Brother','Sister','Wife','Husband','Son','Daughter'].map(t=><option key={t}>{t}</option>)}</select></label>
 <label className="shared-add-wide">Full name<input name="fullName" required maxLength={200} autoComplete="off"/></label>
 <label>Person type<select value={identity} onChange={e=>setIdentity(e.target.value)}><option value="ACCOUNT">MyAaptha account / invite</option><option value="MANAGED">Managed person</option></select></label>
 {identity==='MANAGED'&&<label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="OTHER">Other managed person</option><option value="CHILD">Child / dependent</option><option value="MEMORIAL">Memorial person</option></select></label>}
 <label>Gender<select value={gender} onChange={e=>setGender(e.target.value)}><option value="">Not specified</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="UNSPECIFIED">Prefer not to say</option></select></label>
 <label>Date of birth<input name="dateOfBirth" type="date" max={localDateInputValue()}/></label>
 {identity==='ACCOUNT'&&<><label>Phone and email<select name="contactPrivacy" ><option value="private">Private - only me</option><option value="invite">Account matching and invitation only</option></select></label><label>Mobile number<input name="phoneNumber" type="tel" placeholder="+91 98765 43210" maxLength={32}/></label><label>Email<input name="email" type="email" maxLength={254}/></label><small className="shared-add-wide">Enter a mobile number or email. An existing account is linked without changing its profile.</small></>}
 <label>View<select name="visibilityScope" defaultValue="FRIENDS_RELATIVES"><option value="TREE">Tree members</option><option value="FRIENDS_RELATIVES">Friends & relatives</option><option value="RELATIVES">Relatives</option><option value="FRIENDS">Friends</option><option value="PUBLIC">Public</option></select></label>
 {child&&partners.length>1&&!unknown&&<label>Other parent<select required value={parent} onChange={e=>setParent(e.target.value)}><option value="">Choose the other parent</option>{partners.map(id=><option key={id} value={id}>{people.find(p=>p.id===id)?.displayName}</option>)}</select></label>}
 {child&&partners.length===1&&!unknown&&<p className="shared-add-wide">Other parent: {people.find(p=>p.id===partners[0])?.displayName}</p>}
 {child&&<label className="shared-add-check"><input type="checkbox" checked={unknown} onChange={e=>{setUnknown(e.target.checked);setParent('');}}/>Other parent not known</label>}
 </div><footer><button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button><button className="btn btn-primary">{busy?'Adding…':'Add relationship'}</button></footer></fieldset></form>;
}
