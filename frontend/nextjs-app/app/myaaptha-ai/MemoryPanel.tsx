import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {authenticatedRequest} from '../lib/api';
import s from './page.module.css';

type Note={text:string|null;revision:string|null};
const path='/api/ai/companion/memory';

export default function MemoryPanel({allowed,revision,select,disabled}:{
 allowed:boolean;revision?:string;select:(revision?:string)=>void;disabled:boolean;
}){
 const [note,setNote]=useState<Note>();
 const [draft,setDraft]=useState('');
 const [busy,setBusy]=useState(false);
 const [confirm,setConfirm]=useState(false);
 const [message,setMessage]=useState('');
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);

 async function change(method:'GET'|'PUT'|'DELETE'){
  if(active.current)return;
  select();setBusy(true);setMessage('');setConfirm(false);
  const controller=new AbortController();
  active.current=controller;
  try{
   const result=await authenticatedRequest<Note>(path,{method,signal:controller.signal,cache:'no-store',
    body:method==='PUT'?JSON.stringify({text:draft.trim(),revision:note?.revision,consent:true}):undefined});
   if(controller.signal.aborted)return;
   const saved=method==='DELETE'?{text:null,revision:null}:result;
   setNote(saved);setDraft(saved.text??'');
   setMessage(method==='DELETE'?'Saved note deleted. Clear chat to remove any earlier references here.':
    method==='PUT'?'Saved. Choose whether to include this note below.':'');
  }catch{
   if(!controller.signal.aborted)setMessage('Memory could not be updated. Check AI controls and reload the note.');
  }finally{active.current=null;setBusy(false);}
 }
 return <details className={s.memory}>
  <summary>Long-term memory · {revision?'Included in this chat':'Off for this chat'}</summary>
  <p>Save one encrypted note to your account until you delete it. Only what you write here is saved. Clear chat leaves this note intact.</p>
  <fieldset disabled={disabled||busy}>
   {allowed?<><button type="button" onClick={()=>void change('GET')}>{note?'Reload note':'View or create note'}</button>
    {note&&<>
     <label>My saved context
      <textarea dir="auto" rows={3} maxLength={800} value={draft} autoComplete="off" spellCheck={false}
       placeholder="For example, I’m studying for exams and prefer short plans."
       onChange={e=>{select();setDraft(e.target.value);setMessage('');}}/>
     </label>
     <button type="button" disabled={!draft.trim()||draft.trim()===note.text} onClick={()=>void change('PUT')}>Save to my account</button>
     {note.revision&&draft===note.text&&<label className={s.consent}>
      <input type="checkbox" checked={!!revision} onChange={e=>select(e.target.checked?note.revision!:undefined)}/>
      Include this note with messages to OpenAI in this chat. Earlier replies may still reflect it after you switch it off.
     </label>}
    </>}
   </>:<p>Enable AI, sensitive data and personalization in <Link href="/ai-activity">AI controls</Link> to view or save a note. You can still delete it.</p>}
   {confirm?<><button type="button" onClick={()=>void change('DELETE')}>Confirm deletion</button>
    <button type="button" onClick={()=>setConfirm(false)}>Cancel</button></>:
    <button type="button" onClick={()=>setConfirm(true)}>Delete saved note</button>}
  </fieldset>
  {message&&<p role="status">{message}</p>}
 </details>;
}
