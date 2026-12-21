'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ApiError,authenticatedRequest,fetchAiPreferences,fetchHelpStatus} from '../lib/api';
import s from './page.module.css';
import MemoryPanel from './MemoryPanel';
import BirthdayPanel from './BirthdayPanel';
import {useVoice} from './useVoice';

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
 const voice=useVoice();
 const [personal,setPersonal]=useState(false);
 const [revision,select]=useState<string>();
 const [session,reset]=useState(0);

 function stopReading(){
  if(speech.current){speech.current=null;window.speechSynthesis.cancel();}
  setReading(null);
 }
 useEffect(()=>{
  const hide=()=>{if(document.hidden)stopReading();};
  document.addEventListener('visibilitychange',hide);
  return ()=>document.removeEventListener('visibilitychange',hide);
 },[]);
 function read(index:number,content:string,locale?:string){
  stopReading();
  if(reading===index)return;
  const synth=window.speechSynthesis;
  const language=(locale||voice.language||navigator.language).split('-')[0];
  const voices=synth?.getVoices().filter(v=>v.localService)??[];
  const local=voices.find(v=>v.lang.split('-')[0]===language);
  if(!local){
   setError('No on-device voice is available. Read aloud only uses local voices.');
   return;
  }
  const utterance=new SpeechSynthesisUtterance(content);
  utterance.voice=local;
  utterance.lang=local.lang;
  utterance.onend=utterance.onerror=()=>{
   if(speech.current===utterance){speech.current=null;setReading(null);}
  };
  setError('');speech.current=utterance;setReading(index);
  synth.speak(utterance);
 }

 function clear(){
  voice.cancel();select(undefined);reset(n=>n+1);
  stopReading();
  request.current?.abort();
  request.current=null;
  setMessages([]);setPending('');setDraft('');setConsent(false);setError('');
 }
 useEffect(()=>{
  let live=true;
  Promise.all([fetchAiPreferences(),fetchHelpStatus().catch(()=>({aiConfigured:false}))]).then(([prefs,provider])=>{
   if(live)setPersonal(prefs.aiEnabled&&prefs.allowSensitiveData&&prefs.allowPersonalization);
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
  if(!message||!consent||request.current||voice.listening||status!=='ready')return;
  const aloud=voice.spoken;
  voice.cancel();
  stopReading();
  const controller=new AbortController();
  request.current=controller;
  setError('');setPending(message);setDraft('');
  try{
   const {answer}=await authenticatedRequest<{answer:string}>('/api/ai/companion',{
    method:'POST',signal:controller.signal,
    body:JSON.stringify({message,consent,history:recent(messages),memoryRevision:revision})
   });
   if(controller.signal.aborted)return;
   setMessages(old=>[...old.slice(-38),{role:'user',content:message},{role:'assistant',content:answer}]);
   if(aloud&&!document.hidden)read(Math.min(messages.length,38)+1,answer);
  }catch(e){
   if(controller.signal.aborted)return;
   setDraft(message);
   if(revision&&e instanceof ApiError&&[403,409].includes(e.status)){
    select(undefined);reset(n=>n+1);
    setError('Saved memory changed or is unavailable. Review the note before trying again.');return;
   }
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
     <button key={label} type="button" disabled={voice.listening||!!draft.trim()} onClick={()=>{voice.cancel();setDraft(prompt);field.current?.focus();}}>
      <strong>{label}</strong>{prompt}
     </button>)}</div>
   </div>:<div ref={log} className={s.log} role="log" aria-label="Conversation">
    {messages.map(({role,content},i)=><div key={i} className={s[role]}>
     <strong>{role==='user'?'You':'MyAaptha AI'}</strong><p dir="auto">{content}</p>
     {role==='assistant'&&!pending&&!voice.listening&&<button type="button" onClick={()=>read(i,content)}>{reading===i?'Stop reading':'Read aloud'}</button>}
    </div>)}
    {pending&&<><div className={s.user}><strong>You</strong><p dir="auto">{pending}</p></div><p role="status">Thinking…</p></>}
   </div>}
   <BirthdayPanel key={'birthday-'+session} allowed={personal} speaking={reading===-1} disabled={voice.listening||!!pending}
     play={(text,lang)=>read(-1,text,lang)} stop={()=>{if(reading===-1)stopReading();}}/>
   <MemoryPanel key={session} allowed={personal} revision={revision} select={select} disabled={!!pending||voice.listening}/>
   <form className={s.compose} onSubmit={event=>{event.preventDefault();void send();}}>
    {status==='loading'&&<p role="status">Checking your AI preferences…</p>}
    {status==='off'&&<p role="status">To chat, enable AI and sensitive data processing in <Link href="/ai-activity">AI controls</Link>, then return here.</p>}
    {status==='unavailable'&&<p role="alert">Chat is unavailable. Refresh to check again.</p>}
    {status==='ready'&&<label className={s.consent}><input type="checkbox" checked={consent} disabled={!!pending} onChange={e=>setConsent(e.target.checked)}/>
     I agree to send my message and up to four recent exchanges to OpenAI for this chat.</label>}
    {status==='ready'&&(voice.supported?<div className={s.voice}>
     <small>Your browser may send audio to its speech service. Review the transcript before sending. Voice messages play replies aloud using a matching on-device voice.</small>
     <select aria-label="Voice language" disabled={voice.listening||!!pending} value={voice.language} onChange={e=>voice.setLanguage(e.target.value)}>
      <option value="">Device language</option><option value="en-IN">English (India)</option>
      <option value="te-IN">Telugu</option><option value="hi-IN">Hindi</option>
      <option value="ta-IN">Tamil</option><option value="kn-IN">Kannada</option>
     </select>
     {voice.listening?<><button type="button" onClick={voice.stop}>Finish speaking</button>
      <button type="button" onClick={voice.cancel}>Cancel voice</button></>:
      <button type="button" disabled={!consent||!!pending||!!draft.trim()} onClick={()=>{
       stopReading();setError('');voice.start(setDraft,setError);
      }}>Tap to speak</button>}
     {voice.spoken&&!voice.listening&&<button type="button" onClick={voice.cancel}>Reply as text only</button>}
    </div>:<small>Voice input is unavailable in this browser. You can type or use keyboard dictation.</small>)}
    <div className={s.row}>
     <textarea ref={field} dir="auto" aria-label="Your message" maxLength={2000} rows={2} autoComplete="off" spellCheck={false}
      placeholder="Write a message…" value={draft} disabled={!!pending||voice.listening} onChange={e=>{setDraft(e.target.value);if(!e.target.value)voice.cancel();}}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
     <button disabled={!draft.trim()||!consent||voice.listening||!!pending||status!=='ready'}>Send</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    <small>MyAaptha keeps the last 20 exchanges on this page only. Provider retention rules may apply. Leave out names, passwords and account numbers.</small>
   </form>
  </div>
  <footer>AI can make mistakes. Check important decisions with a qualified professional. In immediate danger, contact local emergency services. For app questions, visit <Link href="/help">application help</Link>.</footer>
 </section>;
}
