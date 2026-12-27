import {useState} from 'react';
import {shortcuts,normalizeVoice} from '../components/voiceShortcuts';
import {useVoice} from '../myaaptha-ai/useVoice';

const terms:Record<string,string[]>={
  Father:['father','dad','నాన్న','తండ్రి','पिता','पापा'],
  Mother:['mother','mom','అమ్మ','తల్లి','माँ','मां'],
  Brother:['brother','అన్న','తమ్ముడు','भाई'],
  Sister:['sister','అక్క','చెల్లి','बहन'],
  Husband:['husband','భర్త','पति'],
  Wife:['wife','భార్య','पत्नी'],
  Son:['son','కొడుకు','కుమారుడు','बेटा'],
  Daughter:['daughter','కూతురు','కుమార్తె','बेटी']
};

function draftFromSpeech(text:string,allowed:string[]){
  const words=text.trim().replace(/[.!?।]+$/,'').split(/\s+/);
  if(['add','my','నా','मेरे','मेरी','मेरा'].includes(normalizeVoice(words[0]||'')))words.shift();
  if(normalizeVoice(words[0]||'')==='my')words.shift();
  const term=normalizeVoice(words.shift()||'').replace(/[,，]$/,'');
  const relation=allowed.find(value=>terms[value]?.includes(term));
  const name=words.join(' ');
  if(!relation||!name||name.length>100||!new RegExp(String.raw`^\p{L}[\p{L}\p{M} .’'\u200c\u200d-]*$`,'u').test(name))return null;
  return {relation,name};
}

export default function RelationshipVoice({allowed,apply,disabled}:{
  allowed:string[];apply:(name:string,relation:string)=>void;disabled:boolean;
}){
  const voice=useVoice();
  const [draft,setDraft]=useState<ReturnType<typeof draftFromSpeech>>(null);
  const [notice,setNotice]=useState('');
  if(!voice.supported)return null;
  const lang=voice.language||navigator.language;
  const example=lang.startsWith('te')?'అక్క మీరా':lang.startsWith('hi')?'बहन मीरा':'Sister Mira';
  return <details className="tree-voice" onToggle={e=>{if(!e.currentTarget.open){voice.cancel();setDraft(null);setNotice('');}}}>
    <summary>Fill name and relationship by voice</summary>
    <p>Say the relationship first, then the name. Try “{example}”. Keep phone numbers and email private. Your browser may process audio online.</p>
    <div className="family-keyword-row">
      <select aria-label="Relationship voice language" value={voice.language} disabled={voice.listening||disabled}
        onChange={e=>{voice.setLanguage(e.target.value);setDraft(null);setNotice('');}}>
        <option value="">Device language</option>
        {Object.entries(shortcuts).map(([code,list])=><option key={code} value={code}>{list[0]}</option>)}
      </select>
      <button type="button" disabled={disabled} onClick={()=>{
        setNotice('');setDraft(null);
        if(voice.listening){voice.cancel();return;}
        voice.start(text=>{
          voice.cancel();
          const parsed=draftFromSpeech(text,allowed);
          if(parsed)setDraft(parsed);
          else setNotice('Please try a family relationship followed by a name, or fill in the fields below.');
        },setNotice);
      }}>{voice.listening?'Stop listening':'Speak relationship and name'}</button>
    </div>
    {draft&&<div className="family-keyword-row">
      <strong>{draft.name} · {draft.relation}</strong>
      <button type="button" disabled={disabled} onClick={()=>{
        apply(draft.name,draft.relation);setDraft(null);
        setNotice('Check the details below. Nothing has been saved or sent yet.');
      }}>Use these details</button>
      <button type="button" onClick={()=>setDraft(null)}>Discard</button>
    </div>}
    {notice&&<p role="status">{notice}</p>}
  </details>;
}
