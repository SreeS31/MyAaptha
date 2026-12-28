import {useState} from 'react';
import {normalizeVoice,shortcuts} from '../components/voiceShortcuts';
import {useVoice} from '../myaaptha-ai/useVoice';

const commands = {
  'en-IN':['Next match','Previous match','Clear search','Fit family','Zoom in','Zoom out','Reset zoom','Focus on owner'],
  'te-IN':['తర్వాతి ఫలితం','మునుపటి ఫలితం','శోధన తొలగించు','కుటుంబం మొత్తం చూపించు','పెద్దగా చూపించు','చిన్నగా చూపించు','జూమ్ రీసెట్ చేయి','యజమానిని చూపించు'],
  'hi-IN':['अगला परिणाम','पिछला परिणाम','खोज हटाएं','पूरा परिवार दिखाएं','बड़ा करें','छोटा करें','ज़ूम रीसेट करें','मालिक को दिखाएं']
};

const actions=['fit','zoomIn','zoomOut','resetZoom','focusOwner'] as const;
export type TreeControls=Record<typeof actions[number],()=>void>;

export default function TreeVoice({find,step,clear,controls}:{
  controls:TreeControls;
  find:(query:string)=>void;step:(delta:number)=>void;clear:()=>void;
}){
  const voice=useVoice();
  const [error,setError]=useState('');
  if(!voice.supported)return null;
  const locale=voice.language||navigator.language;
  const options=locale.startsWith('te')?commands['te-IN']:locale.startsWith('hi')?commands['hi-IN']:commands['en-IN'];
  function receive(text:string){
    voice.cancel();
    const spoken=normalizeVoice(text);
    const index=options.findIndex((label,i)=>normalizeVoice(label)===spoken||normalizeVoice(commands['en-IN'][i])===spoken);
    if(index===0)step(1);
    else if(index===1)step(-1);
    else if(index===2)clear();
    else if(index>=3)controls[actions[index-3]]();
    else if(spoken)find(text.trim().replace(/[.!?।]+$/,''));
  }
  return <details className="tree-voice" onToggle={e=>{if(!e.currentTarget.open)voice.cancel();}}>
    <summary>Voice search</summary>
    <p>Say a name, place or relationship. Your browser may process audio online.</p>
    <p>Search results — {options.slice(0,3).join(' / ')}</p>
    <p>Tree view — {options.slice(3).join(' / ')}</p>
    <div className="family-keyword-row">
      <select aria-label="Tree voice language" disabled={voice.listening} value={voice.language} onChange={e=>voice.setLanguage(e.target.value)}>
        <option value="">Device language</option>
        {Object.entries(shortcuts).map(([code,list])=><option key={code} value={code}>{list[0]}</option>)}
      </select>
      <button type="button" onClick={()=>{
        setError('');
        if(voice.listening)voice.cancel();
        else voice.start(receive,setError);
      }}>{voice.listening?'Stop listening':'Speak to search'}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
  </details>;
}
