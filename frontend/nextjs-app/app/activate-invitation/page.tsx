'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {claimEmailInvitation,emailInvitationPolicy,startEmailInvitation} from '../lib/api';

export default function ActivateInvitation(){
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState('');
  const [configured,setConfigured]=useState<boolean|null>(null),[sent,setSent]=useState(false),[done,setDone]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const load=()=>{setConfigured(null);void emailInvitationPolicy().then(p=>{setConfigured(p.configured);setMessage(p.configured?'':'Email activation is awaiting email service setup. Your tree entry is safe.');}).catch(()=>setMessage('Could not check email activation. Please retry.'));};
  useEffect(load,[]);
  return <main className="container account-access-page"><section className="card" style={{maxWidth:520,margin:'2rem auto'}}>
    <h1>Activate your invitation</h1><p>Use the email saved when you were added to MyAaptha. Your existing relationship tree entry will be kept.</p>
    {!done&&<form style={{display:'grid',gap:16}} onSubmit={async event=>{event.preventDefault();setBusy(true);setMessage('');try{if(sent){await claimEmailInvitation(email.trim(),code.trim(),username.trim(),password);setDone(true);setPassword('');setCode('');setMessage('Your account is ready. Sign in with your email or username and the password you chose.');}else{await startEmailInvitation(email.trim());setSent(true);setMessage('If this email has an eligible invitation, a code has been sent. Check your inbox and spam folder.');}}catch(error){setMessage((error as Error).message);}finally{setBusy(false);}}}>
      <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={email} disabled={busy||sent} onChange={e=>setEmail(e.target.value)}/></label>
      {sent&&<><label>Email code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={code} disabled={busy} onChange={e=>setCode(e.target.value)}/></label>
        <label>Choose a username<input required pattern="[A-Za-z0-9_]{3,40}" minLength={3} maxLength={40} autoComplete="username" value={username} disabled={busy} onChange={e=>setUsername(e.target.value)}/><small>3–40 letters, numbers or underscores.</small></label>
        <label>Choose a password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/><small>At least 8 characters, including letters and numbers.</small></label>
        <button type="button" disabled={busy} onClick={()=>{setSent(false);setCode('');setPassword('');setMessage('');}}>Change email or request a new code</button></>}
      <button disabled={busy||configured!==true}>{busy?'Please wait…':sent?'Activate account':'Send email code'}</button>
    </form>}
    <p role="status" aria-live="polite">{message}</p>
    {configured!==true&&!done&&<button type="button" onClick={load}>Check availability again</button>}
    <p><Link href="/auth">Sign in</Link></p>
  </section></main>;
}
