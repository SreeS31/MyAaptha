import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {authenticatedRequest} from '../lib/api';
import s from './page.module.css';

type Birthday={name:string;date:string;source:string};

type Playback={speaking:boolean;disabled:boolean;play:(text:string,lang:string)=>void;stop:()=>void};
export default function BirthdayPanel({allowed,...audio}:Playback&{allowed:boolean}){
 const [open,setOpen]=useState(false);
 return <div className={s.memory}>
  <button type="button" aria-expanded={open} onClick={()=>{audio.stop();setOpen(!open);}}>Birthday greetings · పుట్టినరోజు శుభాకాంక్షలు · जन्मदिन</button>
  {open&&(allowed?<BirthdayDraft {...audio}/>:<p>Enable AI, sensitive data and personalization in <Link href="/ai-activity">AI controls</Link> and return to use birthday suggestions.</p>)}
 </div>;
}

function BirthdayDraft({speaking,disabled,play,stop}:Playback){
 const [rows,setRows]=useState<Birthday[]>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const [selected,setSelected]=useState<number>();
 const [draft,setDraft]=useState('');
 const [lang,setLang]=useState('en');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;

 async function lookup(){
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setBusy(true);setError(false);setRows(undefined);
  try{
   const list=await authenticatedRequest<Birthday[]>('/api/ai/companion/birthdays',{
    method:'POST',signal:controller.signal,body:JSON.stringify({zone,consent:true})
   });
   setRows(list);
  }catch{setError(true);}
  finally{request.current=null;setBusy(false);}
 }

 return <section aria-label="Birthday assistant">
  <p>Use my calendar for today and the next six days ({zone}). Drafts stay on this page. Nothing is sent to a chat provider or recipient.</p>
  {selected===undefined?<fieldset disabled={busy}>
   <button type="button" onClick={lookup}>{busy?'Checking…':'Show my upcoming birthdays'}</button>
   {error&&<p role="alert">Could not check birthdays. Review AI controls and try again.</p>}
   {rows&&<p role="status">{rows.length?'Choose one entry to draft a greeting.':'No visible birthdays in the next seven days.'}</p>}
   {!!rows?.length&&<label>Greeting language <select value={lang} onChange={e=>setLang(e.target.value)}>
    <option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option>
   </select></label>}
   {rows?.map(({name,date,source},i)=><button type="button" key={i} style={{overflowWrap:'anywhere',whiteSpace:'normal'}} onClick={()=>{
    setSelected(i);
    setDraft(lang==='hi'?`${name}, जन्मदिन की हार्दिक शुभकामनाएँ! आपका आने वाला साल खुशियों और अच्छी सेहत से भरा रहे।`
     :lang==='te'?`${name} గారికి పుట్టినరోజు శుభాకాంక్షలు! మీరు ఎల్లప్పుడూ ఆరోగ్యంగా, ఆనందంగా ఉండాలని కోరుకుంటున్నాను.`:`Happy birthday, ${name}! Wishing you good health, happiness and a wonderful year ahead.`);
   }}>{i+1}. {name} · {date.split('-').reverse().join('/')} · {source}</button>)}
  </fieldset>:<>
   <label>Greeting draft for {rows?.[selected].name}<textarea lang={lang} value={draft} rows={4} maxLength={2000} onChange={e=>{stop();setDraft(e.target.value);}}/></label>
   <button type="button" disabled={!speaking&&(disabled||!draft.trim())} onClick={()=>speaking?stop():play(draft,lang)}>{speaking?'Stop greeting':'Read greeting aloud'}</button>
   <button type="button" onClick={()=>{stop();setSelected(undefined);setDraft('');setRows(undefined);}}>Discard greeting</button>
  </>}
 </section>;
}
