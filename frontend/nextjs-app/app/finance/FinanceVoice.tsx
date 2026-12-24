import {useEffect,useRef,useState} from 'react';
import type {PlanItem} from '../lib/household-finance';

type Recognition={processLocally?:boolean;lang:string;start:()=>void;abort:()=>void;
 onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
 onerror:()=>void;onend:()=>void};
type Engine=new()=>Recognition;

export default function FinanceVoice({item,apply}:{item:PlanItem;apply:(value:PlanItem)=>void}){
 const [text,setText]=useState(''),[message,setMessage]=useState(''),[listening,setListening]=useState(false);
 const active=useRef<Recognition|null>(null);
 function cancel(){const r=active.current;active.current=null;r?.abort();}
 useEffect(()=>()=>cancel(),[]);
 function listen(){
  if(active.current){cancel();setListening(false);return;}
  const browser=window as Window & {SpeechRecognition?:Engine;webkitSpeechRecognition?:Engine};
  const Engine=browser.SpeechRecognition||browser.webkitSpeechRecognition;
  const unavailable='Local English recognition unavailable. Use keyboard dictation or type below.';
  setMessage('');
  try{
   if(!Engine)throw Error();
   const r=new Engine();
   if(!('processLocally' in r))throw Error();
   r.processLocally=true;r.lang='en-IN';
   active.current=r;
   r.onresult=e=>{if(active.current===r)setText(e.results[0][0].transcript);};
   r.onerror=()=>{if(active.current===r){setMessage(unavailable);active.current=null;setListening(false);}};
   r.onend=()=>{if(active.current===r){active.current=null;setListening(false);}};
   setText('');setListening(true);r.start();
  }catch{active.current=null;setListening(false);setMessage(unavailable);}
 }
 function fill(){
  const match=text.trim().replace(/[.!]$/,'').match(/^([^\d]+?)\s+(?:₹\s*|rs\.?\s*|rupees\s+)?(\d+(?:,\d{2})*,\d{3}|\d+)(\.\d{1,2})?(?:\s+rupees)?\s+(monthly|quarterly|yearly|annually|once|per month|per year|one time)$/i);
  if(!match){setMessage('Use one name, a number and a frequency. For example, Home rent 15000 monthly.');return;}
  const amount=Number(match[2].replaceAll(',','')+(match[3]||''));
  const name=match[1].trim();
  if(!name||name.length>100||amount<=0||amount>1e12){setMessage('Check the name and amount.');return;}
  const freq=match[4].toLowerCase();
  const frequency=freq==='quarterly'?'QUARTERLY':/year|annual/.test(freq)?'YEARLY':/once|one time/.test(freq)?'ONCE':'MONTHLY';
  const categories=item.direction==='INCOME'?['salary','business','rent','pension','freelance']:['rent','groceries','food','education','clothing','health','insurance','utilities','transport','travel','tax'];
  const category=categories.find(c=>name.toLowerCase().split(/\s+/).includes(c))?.toUpperCase()||('OTHER '+item.direction);
  apply({...item,name,amount,frequency,category});
  setMessage('Review the amount, category, frequency and dates before adding to your plan.');
 }
 return <details className="finance-voice"><summary>Voice entry</summary>
  <p>Say “{item.direction==='INCOME'?'Salary 50000 monthly':'Home rent 15000 monthly'}”. Use monthly, quarterly, yearly or once. The microphone requires local English recognition. Keyboard dictation uses your device settings.</p>
  <button type="button" onClick={listen}>{listening?'Cancel listening':'Start microphone'}</button>
  <label>Review dictation<textarea value={text} disabled={listening} maxLength={200} onChange={e=>setText(e.target.value)}/></label>
  <button type="button" disabled={listening||!text.trim()} onClick={fill}>Fill for review</button>
  <p role="status">{message}</p>
 </details>;
}
