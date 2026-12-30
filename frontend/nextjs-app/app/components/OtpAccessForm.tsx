'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {otpPolicy,startAccessCode,finishAccessCode,resolveRegistration,completeRegistration,type OtpPurpose} from '../lib/api';
import MotherTongueSelect from './MotherTongueSelect';
import CountryPhoneInput from './CountryPhoneInput';
export default function OtpAccessForm({own=false,initialPurpose='LOGIN'}:{own?:boolean;initialPurpose?:OtpPurpose}){
 const [sharedRequested,setSharedRequested]=useState(false);
 const [savedConnection,setSavedConnection]=useState(false);
 const router=useRouter();const [purpose,setPurpose]=useState<OtpPurpose>(own?'VERIFY':initialPurpose),[channel,setChannel]=useState<'EMAIL'|'SMS'>('EMAIL');
 const [policy,setPolicy]=useState<Awaited<ReturnType<typeof otpPolicy>>|null>(null),[destination,setDestination]=useState(''),[challenge,setChallenge]=useState(''),[code,setCode]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{if(!own){const params=new URLSearchParams(window.location.search);setSharedRequested(params.get('after')==='shared');const p=params.get('purpose');if(p==='REGISTER'||p==='RECOVER')setPurpose(p);}void otpPolicy().then(value=>{setPolicy(value);if(!value.email&&value.sms)setChannel('SMS');}).catch(()=>setMessage('Could not check verification availability. Refresh to try again.'));},[own]);
 const [openShared,setOpenShared]=useState(false);
 async function continueSignIn(){
  if(busy)return;
  setBusy(true);
  try{
   const result=await startAccessCode(channel,'LOGIN',destination.trim());
   setOpenShared(savedConnection);
   setPurpose('LOGIN');setSetupTicket('');setCode('');setPassword('');
   setChallenge(result.challengeId);setDone(false);
   setMessage('Enter the new sign-in code sent to your verified contact.');
  }catch(error){setMessage((error as Error).message);}
  finally{setBusy(false);}
 }
 function reset(){setOpenShared(false);setSavedConnection(false);setSetupTicket('');setChallenge('');setCode('');setPassword('');setDone(false);setMessage('');}
 const [motherTongue,setMotherTongue]=useState('');
 const [setupTicket,setSetupTicket]=useState('');
 const available=policy?.enabled&&(channel==='EMAIL'?policy.email:policy.sms&&policy.smsPurposes.includes(purpose));
 return <section className="card" style={{maxWidth:540,margin:'2rem auto',padding:24}}><h1>{own?'Verify your contact':purpose==='REGISTER'?'Create your account':purpose==='RECOVER'?'Reset password':'Sign in with a code'}</h1>
 {sharedRequested&&<p>Shared trees will open after sign-in. Use the email or mobile number from your invitation.</p>}
 {!own&&<label>Action<select disabled={busy||!!challenge} value={purpose} onChange={e=>{setPurpose(e.target.value as OtpPurpose);reset();}}><option value="LOGIN">Sign in</option><option value="REGISTER">Get started</option><option value="RECOVER">Forgot password</option></select></label>}
 {!own&&!done&&!challenge&&purpose==='REGISTER'&&<p>Invited to a tree, circle or group? Verify the same mobile number or email that received the invitation. After sign-in, look for Who added me on your dashboard.</p>}
 {!own&&!done&&!challenge&&purpose==='RECOVER'&&<p>Choose SMS or email below. Use a verified contact already linked to your account.</p>}
 {done&&purpose==='RECOVER'&&<Link className="btn btn-primary" href={sharedRequested?'/auth?after=shared':'/auth'}>Sign in with your new password</Link>}
 {!done&&<form style={{display:'grid',gap:16,marginTop:16}} onSubmit={async event=>{event.preventDefault();setBusy(true);setMessage('');try{
  if(!challenge){const result=await startAccessCode(channel,purpose,destination.trim());setChallenge(result.challengeId);setMessage(`If this contact is eligible, a code has been sent. Use the latest code within ${channel==='SMS'?5:10} minutes.`);}
  else if(purpose==='REGISTER'&&!setupTicket){const route=await resolveRegistration(challenge,code);setCode('');if(route.action==='SIGN_IN'){setDone(true);setMessage('Welcome back. Your account is ready. Sign in with your password, or choose Forgot password.');}else{setSavedConnection(route.savedConnection);setSetupTicket(route.setupTicket!);setMessage(route.savedConnection?'Your contact was saved in a relationship. You have not joined yet. Choose your own login to continue.':'Contact verified. Choose your login to create your account.');}}
  else{if(purpose==='REGISTER')await completeRegistration(setupTicket,username,password,name,motherTongue||undefined);else await finishAccessCode(purpose,{challengeId:challenge,code,password:purpose==='RECOVER'?password:undefined});setPassword('');setCode('');setDone(true);if(purpose==='LOGIN')router.replace(sharedRequested||openShared?'/relationship-tree?view=shared':'/dashboard');else setMessage(purpose==='VERIFY'?'Contact verified. You can now use it for sign-in and recovery.':purpose==='REGISTER'?(savedConnection?'Account ready. Sign in and open Shared trees to find your existing connections.':'Account ready. Sign in to start your tree or choose contacts to add.'):'Password updated. Sign in with your new password.');}
 }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}}}>
 <label>Send code by<select disabled={busy||!!challenge} value={channel} onChange={e=>{setChannel(e.target.value as 'EMAIL'|'SMS');setDestination('');reset();}}><option value="EMAIL" disabled={!policy?.email}>Email{policy&&!policy.email?' — unavailable':''}</option><option value="SMS" disabled={!policy?.sms||!policy?.smsPurposes.includes(purpose)}>SMS{policy&&!policy.sms?' — unavailable':''}</option></select></label>
 {!own&&<label>{channel==='EMAIL'?'Email address':'Mobile number'}{channel==='EMAIL'?<input required type="email" maxLength={254} autoComplete="email" disabled={busy||!!challenge} value={destination} onChange={e=>setDestination(e.target.value)}/>:busy||!!challenge?<input type="tel" readOnly disabled value={destination}/>:<fieldset disabled={busy||!!challenge} style={{border:0,padding:0,margin:0}}><CountryPhoneInput required value={destination} onChange={setDestination}/></fieldset>}</label>}
 {own&&<p>The code goes to the selected contact already saved on your account.</p>}
 {challenge&&<>{!setupTicket&&<label>Verification code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} disabled={busy} value={code} onChange={e=>setCode(e.target.value)}/></label>}
 {purpose==='REGISTER'&&!!setupTicket&&<><label>Username<input required pattern="[A-Za-z0-9._-]{3,64}" maxLength={64} autoComplete="username" disabled={busy} value={username} onChange={e=>setUsername(e.target.value)}/></label><label>Name (optional)<input maxLength={100} disabled={busy} value={name} onChange={e=>setName(e.target.value)}/></label><MotherTongueSelect registration value={motherTongue} onChange={setMotherTongue} disabled={busy}/></>}
 {(purpose==='REGISTER'&&!!setupTicket||purpose==='RECOVER')&&<label>{purpose==='REGISTER'?'Choose a password':'New password'}<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/><small>Use letters and numbers.</small></label>}
 <button type="button" disabled={busy} onClick={reset}>Change details or request a fresh code</button></>}
 <button disabled={busy||!available}>{busy?'Please wait…':setupTicket?'Create my account':challenge?'Verify and continue':'Send verification code'}</button></form>}
 {done&&purpose==='REGISTER'&&policy?.enabled&&(channel==='EMAIL'?policy.email:policy.sms&&policy.smsPurposes.includes('LOGIN'))&&
  <button className="btn btn-primary" type="button" disabled={busy} onClick={()=>void continueSignIn()}>
   {busy?'Please wait...':'Send a sign-in code to the same '+(channel==='SMS'?'phone':'email')}
  </button>}
 <p role="status" aria-live="polite">{message}</p>{policy&&!policy.enabled&&<p>Verified access is awaiting provider setup.</p>}
 {!own&&done&&purpose==='REGISTER'&&<Link className="btn btn-primary" href={sharedRequested||savedConnection?'/auth?after=shared':'/auth'}>Password sign-in</Link>}
 {!own&&<><p>Sign-in and recovery use verified contacts only. Existing members can sign in with their password, then <Link href="/verify-contact">verify their contact</Link> once. Administrators continue using their password and authenticator.</p>{!(done&&(purpose==='REGISTER'||purpose==='RECOVER'))&&<><Link href={sharedRequested||(savedConnection&&openShared)?'/auth?after=shared':'/auth'}>Password sign-in</Link> &middot; </>}<Link href="/recover-account">Forgot password</Link></>}
 </section>;
}
