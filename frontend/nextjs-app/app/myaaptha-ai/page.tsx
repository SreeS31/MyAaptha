'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ApiError,authenticatedRequest,fetchAiPreferences,fetchHelpStatus} from '../lib/api';
import s from './page.module.css';

type Turn={role:'assistant'|'user';content:string};
const starters=[
 ['Personal','I need someone to listen before offering advice.'],
 ['Family','Help me prepare for a difficult family conversation.'],
 ['Health','Help me list questions for my next doctor visit.'],
 ['Money','How can I start a budget with irregular income?'],
 ['Career','I feel stuck at work. Help me explore my options.'],
 ['Education','Help me make a study plan that fits my week.'],
];

function recent(turns:Turn[]){
 let start=turns.length,size=0;
 while(start>=2 && start>turns.length-8){
  size+=turns[start-1].content.length+turns[start-2].content.length;
  if(size>12000)break;
  start-=2;
 }
 return turns.slice(start);
}

export default function CompanionPage(){
 const [status,setStatus]=useState<'loading'|'off'|'ready'|'unavailable'>('loading');
 const [messages,setMessages]=useState<Turn[]>([]);
 const [draft,setDraft]=useState('');
 const [pending,setPending]=useState('');
 const [consent,setConsent]=useState(false);
 const [error,setError]=useState('');
 const request=useRef<AbortController|null>(null);
 const field=useRef<HTMLTextAreaElement>(null);
 const log=useRef<HTMLDivElement>(null);
 const speech=useRef<SpeechSynthesisUtterance|null>(null);
 const [reading,setReading]=useState<number|null>(null);

 function stopReading(){
  if(speech.current){speech.current=null;window.speechSynthesis.cancel();}
  setReading(null);
 }
 function read(index:number,content:string){
  stopReading();
  if(reading===index)return;
  const synth=window.speechSynthesis;
  const language=navigator.language.split('-')[0];
  const voices=synth?.getVoices().filter(v=>v.localService)??[];
  const voice=voices.find(v=>v.lang.split('-')[0]===language)??voices[0];
  if(!voice){
   setError('No on-device voice is available. Read aloud only uses local voices.');
   return;
  }
  const utterance=new SpeechSynthesisUtterance(content);
  utterance.voice=voice;
  utterance.lang=voice.lang;
  utterance.onend=utterance.onerror=()=>{
   if(speech.current===utterance){speech.current=null;setReading(null);}
  };
  setError('');speech.current=utterance;setReading(index);
  synth.speak(utterance);
 }

 function clear(){
  stopReading();
  request.current?.abort();
  request.current=null;
  setMessages([]);setPending('');setDraft('');setConsent(false);setError('');
 }
 useEffect(()=>{
  let live=true;
  Promise.all([fetchAiPreferences(),fetchHelpStatus()]).then(([prefs,provider])=>{
   if(live)setStatus(!prefs.aiEnabled||!prefs.allowSensitiveData?'off':provider.aiConfigured?'ready':'unavailable');
  }).catch(()=>{if(live)setStatus('unavailable');});
  window.addEventListener('pagehide',clear);
  return ()=>{
   live=false;window.removeEventListener('pagehide',clear);request.current?.abort();request.current=null;
   if(speech.current){speech.current=null;window.speechSynthesis.cancel();}
  };
 },[]);
 useEffect(()=>{
  const el=log.current;
  if(el)el.scrollTop=el.scrollHeight;
 },[messages,pending]);

 async function send(){
  const message=draft.trim();
  if(!message||!consent||request.current||status!=='ready')return;
  stopReading();
  const controller=new AbortController();
  request.current=controller;
  setError('');setPending(message);setDraft('');
  try{
   const {answer}=await authenticatedRequest<{answer:string}>('/api/ai/companion',{
    method:'POST',signal:controller.signal,
    body:JSON.stringify({message,consent,history:recent(messages)})
   });
   if(controller.signal.aborted)return;
   setMessages(old=>[...old.slice(-38),{role:'user',content:message},{role:'assistant',content:answer}]);
  }catch(e){
   if(controller.signal.aborted)return;
   setDraft(message);
   if(e instanceof ApiError&&e.status===403)setStatus('off');
   setError(e instanceof ApiError&&e.status===429?'Please wait a minute before trying again.':'I couldn’t get a reply. Your draft is here to try again.');
  }finally{
   if(request.current===controller){request.current=null;setPending('');}
  }
 }

 return <section className={s.page} aria-labelledby="companion-title">
  <header className={s.header}>
   <div><h1 id="companion-title">MyAaptha AI</h1><span>Your AI well-wisher</span></div>
   <button type="button" onClick={clear}>Clear chat</button>
  </header>
  <div className={s.panel}>
   {!messages.length&&!pending?<div className={s.welcome}>
    <h2>What’s on your mind?</h2>
    <p>Talk it through in your own language. Ask for a plan, a fresh perspective, or just a listening ear.</p>
    <div className={s.topics}>{starters.map(([label,prompt])=>
     <button key={label} type="button" disabled={!!draft.trim()} onClick={()=>{setDraft(prompt);field.current?.focus();}}>
      <strong>{label}</strong>{prompt}
     </button>)}</div>
   </div>:<div ref={log} className={s.log} role="log" aria-label="Conversation">
    {messages.map(({role,content},i)=><div key={i} className={s[role]}>
     <strong>{role==='user'?'You':'MyAaptha AI'}</strong><p dir="auto">{content}</p>
     {role==='assistant'&&!pending&&<button type="button" onClick={()=>read(i,content)}>{reading===i?'Stop reading':'Read aloud'}</button>}
    </div>)}
    {pending&&<><div className={s.user}><strong>You</strong><p dir="auto">{pending}</p></div><p role="status">Thinking…</p></>}
   </div>}
   <form className={s.compose} onSubmit={event=>{event.preventDefault();void send();}}>
    {status==='loading'&&<p role="status">Checking your AI preferences…</p>}
    {status==='off'&&<p role="status">To chat, enable AI and sensitive data processing in <Link href="/ai-activity">AI controls</Link>, then return here.</p>}
    {status==='unavailable'&&<p role="alert">Chat is unavailable. Refresh to check again.</p>}
    {status==='ready'&&<label className={s.consent}><input type="checkbox" checked={consent} disabled={!!pending} onChange={e=>setConsent(e.target.checked)}/>
     I agree to send my message and up to four recent exchanges to OpenAI for this chat.</label>}
    <div className={s.row}>
     <textarea ref={field} dir="auto" aria-label="Your message" maxLength={2000} rows={2} autoComplete="off" spellCheck={false}
      placeholder="Write a message…" value={draft} disabled={!!pending} onChange={e=>setDraft(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
     <button disabled={!draft.trim()||!consent||!!pending||status!=='ready'}>Send</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    <small>MyAaptha keeps the last 20 exchanges on this page only. Provider retention rules may apply. Leave out names, passwords and account numbers.</small>
   </form>
  </div>
  <footer>AI can make mistakes. Check important decisions with a qualified professional. In immediate danger, contact local emergency services. For app questions, visit <Link href="/help">application help</Link>.</footer>
 </section>;
}
