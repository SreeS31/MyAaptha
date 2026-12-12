'use client';
import {formatDate} from '../lib/date-display';

import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {authenticatedRequest as request,fetchSessionProfile} from '../lib/api';
type Member={userId:number;username:string;email:string;role:string;phoneVerified:boolean;invitationStatus:string|null;expiresAt:string|null};
export default function AdminAccess(){
 const router=useRouter();const [members,setMembers]=useState<Member[]>([]),[account,setAccount]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 async function load(){const user=await fetchSessionProfile();if(user.role!=='ADMIN'){router.replace('/dashboard');return;}setReady(true);setMembers(await request('/api/admin/access'));}
 async function act(work:()=>Promise<void>){setBusy(true);setError('');try{await work();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 useEffect(()=>{void act(load);},[]);
 return <main className="container" style={{maxWidth:980,padding:24}}><h1>Administrators</h1>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{ready&&<><section className="card"><h2>Add an administrator</h2><p>Invite an existing account. They must verify their phone and confirm an authenticator before Admin access is enabled.</p><form onSubmit={e=>{e.preventDefault();void act(async()=>{await request('/api/admin/access/invite',{method:'POST',body:JSON.stringify({account})});setAccount('');setNotice('Invitation saved. The user will see Admin setup in their account.');await load();});}}><label>Username or email<input required maxLength={254} value={account} onChange={e=>setAccount(e.target.value)}/></label><button className="btn btn-primary" disabled={busy||!account.trim()}>Invite administrator</button></form></section><section aria-label="Administrator accounts">{members.map(m=><article className="card" key={m.userId} style={{marginTop:12}}><h2>{m.username}</h2><p>{m.email}</p><strong>{m.role==='ADMIN'?'Admin':m.invitationStatus==='PENDING'?'Awaiting setup':m.invitationStatus}</strong>{m.role!=='ADMIN'&&<p>{m.phoneVerified?'Phone verified':'Phone verification required'}{m.expiresAt?' · Invitation expires '+formatDate(m.expiresAt):''}</p>}{m.role!=='ADMIN'&&m.invitationStatus==='PENDING'&&<button className="btn btn-secondary" disabled={busy} onClick={()=>void act(async()=>{await request('/api/admin/access/'+m.userId+'/revoke',{method:'POST',body:'{}'});await load();setNotice('Invitation cancelled.');})}>Cancel invitation</button>}</article>)}</section></>}</main>;
}
