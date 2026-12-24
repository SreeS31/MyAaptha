import {useEffect,useRef,useState} from 'react';
import {languages,parseDictation} from './finance-dictation';
import type {PlanItem} from '../lib/household-finance';

type Recognition={processLocally?:boolean;lang:string;start:()=>void;abort:()=>void;
 onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
 onerror:()=>void;onend:()=>void};
type Engine=new()=>Recognition;

export default function FinanceVoice({item,apply}:{item:PlanItem;apply:(value:PlanItem)=>void}){
 const [text,setText]=useState(''),[message,setMessage]=useState(''),[listening,setListening]=useState(false);
 const [locale,setLocale]=useState<keyof typeof languages>('en-IN');
 const language=languages[locale];
 const example=item.direction==='INCOME'?language.income:language.expense;
 const active=useRef<Recognition|null>(null);
 function cancel(){const r=active.current;active.current=null;r?.abort();}
 useEffect(()=>()=>cancel(),[]);
 function listen(){
  if(active.current){cancel();setListening(false);return;}
  const browser=window as Window & {SpeechRecognition?:Engine;webkitSpeechRecognition?:Engine};
  const Engine=browser.SpeechRecognition||browser.webkitSpeechRecognition;
  const unavailable='Local recognition unavailable for '+language.label+'. Use keyboard dictation or type below.';
  setMessage('');
  try{
   if(!Engine)throw Error();
   const r=new Engine();
   if(!('processLocally' in r))throw Error();
   r.processLocally=true;r.lang=locale;
   active.current=r;
   r.onresult=e=>{if(active.current===r)setText(e.results[0][0].transcript);};
   r.onerror=()=>{if(active.current===r){setMessage(unavailable);active.current=null;setListening(false);}};
   r.onend=()=>{if(active.current===r){active.current=null;setListening(false);}};
   setListening(true);r.start();
  }catch{active.current=null;setListening(false);setMessage(unavailable);}
 }
 function fill(){
  const fields=parseDictation(text,item.direction);
  if(!fields){setMessage('Use one name, a number and one frequency. Try “'+example+'”.');return;}
  apply({...item,...fields});
  setMessage('Review the amount, category, frequency and dates before adding to your plan.');
 }
 return <details className="finance-voice" onToggle={event=>{if(!event.currentTarget.open){cancel();setListening(false);}}}><summary>Voice entry</summary>
  <label>Dictation language<select disabled={listening} value={locale} onChange={e=>{setLocale(e.target.value as keyof typeof languages);setMessage('');}}>
   {Object.entries(languages).map(([code,l])=><option value={code} key={code}>{l.label}</option>)}
  </select></label>
  <p>Say <strong lang={locale}>“{example}”</strong>. Use digits and one frequency <span lang={locale}>{language.periods}</span>.</p>
  <p>The microphone requires on-device recognition. Keyboard dictation uses your device settings.</p>
  <button type="button" onClick={listen}>{listening?'Cancel listening':'Start microphone'}</button>
  <label>Review dictation<textarea lang={locale} value={text} disabled={listening} maxLength={200} onChange={e=>{setText(e.target.value);setMessage('');}}/></label>
  <button type="button" disabled={listening||!text.trim()} onClick={fill}>Fill for review</button>
  <p role="status">{message}</p>
 </details>;
}
