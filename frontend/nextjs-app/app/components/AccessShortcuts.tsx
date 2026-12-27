import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {useVoice} from '../myaaptha-ai/useVoice';
import {phrases,shortcut,shortcuts} from './voiceShortcuts';

export default function AccessShortcuts({shared}:{shared:boolean}){
  const voice=useVoice();
  const router=useRouter();
  const [notice,setNotice]=useState('');
  if(!voice.supported)return null;
  const menu=phrases(voice.language);
  const examples=[...menu.slice(1,4),menu[6]];
  function choose(text:string){
    const action=shortcut(text,voice.language);
    voice.cancel();
    if(action===1)router.push(shared?'/verify-access?after=shared':'/verify-access');
    else if(action===2)router.push((shared?'/verify-access?purpose=REGISTER&after=shared':'/verify-access?purpose=REGISTER'));
    else if(action===3)router.push((shared?'/verify-access?purpose=RECOVER&after=shared':'/verify-access?purpose=RECOVER'));
    else if(action===6)router.push('/auth?after=shared');
    else setNotice('Please say one of the phrases below or use the links.');
  }
  return <details onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))voice.cancel();}} onToggle={event=>{if(!event.currentTarget.open)voice.cancel();}}>
    <summary style={{cursor:'pointer',paddingBlock:12}}>Voice shortcuts</summary>
    <p>Say a menu choice only. Never speak your password or verification code. Your browser may process audio online.</p>
    <label>Voice language
      <select disabled={voice.listening} value={voice.language} onChange={event=>voice.setLanguage(event.target.value)}>
        <option value="">Device language</option>
        {Object.entries(shortcuts).map(([code,list])=><option key={code} value={code}>{list[0]}</option>)}
      </select>
    </label>
    <ul>{examples.map(example=><li key={example}>{example}</li>)}</ul>
    <button type="button" className="btn btn-secondary" onClick={()=>{
      setNotice('');
      if(voice.listening)voice.cancel();
      else voice.start(choose,setNotice);
    }}>{voice.listening?'Stop listening':'Speak a menu choice'}</button>
    {notice&&<p role="alert">{notice}</p>}
  </details>;
}
