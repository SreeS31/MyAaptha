import {useEffect,useRef,useState} from 'react';
import {useRelationshipPrompts} from './useRelationshipPrompts';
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

const validName=new RegExp(String.raw`^\p{L}[\p{L}\p{M} .’'\u200c\u200d-]*$`,'u');
function draftFromSpeech(text:string,allowed:string[],pending?:string){
  const words=text.trim().replace(/[.!?।]+$/,'').split(/\s+/);
  if(normalizeVoice(words[0]||'')==='add')words.shift();
  if(['my','నా','मेरे','मेरी','मेरा'].includes(normalizeVoice(words[0]||'')))words.shift();
  const term=normalizeVoice(words[0]||'').replace(/[,，]$/,'');
  const spokenRelation=allowed.find(value=>terms[value]?.includes(term));
  if(spokenRelation)words.shift();
  const relation=spokenRelation||pending;
  if(!relation||!allowed.includes(relation))return null;
  if(!words.length&&spokenRelation)return {relation,name:''};
  const name=words.join(' ');
  if(name.length>100||!validName.test(name))return null;
  return {relation,name};
}

export default function RelationshipVoice({allowed,apply,disabled}:{
  allowed:string[];apply:(name:string,relation:string)=>void;disabled:boolean;
}){
  const voice=useVoice();
  const [draft,setDraft]=useState<ReturnType<typeof draftFromSpeech>>(null);
  const [notice,setNotice]=useState('');
  const panel=useRef<HTMLDetailsElement>(null);
  const lang=voice.language||(typeof navigator==='undefined'?'':navigator.language);
  const prompts=useRelationshipPrompts(lang);
  useEffect(()=>{
    const element=panel.current;
    const parent=element?.parentElement?.closest('details');
    if(!element||!parent)return;
    const close=()=>{if(!parent.open)element.open=false;};
    parent.addEventListener('toggle',close);
    return ()=>parent.removeEventListener('toggle',close);
  },[voice.supported]);
  if(!voice.supported)return null;
  const example=lang.startsWith('te')?'అక్క మీరా':lang.startsWith('hi')?'बहन मीरा':'Sister Mira';
  const waiting=draft&&!draft.name;
  const prompt=lang.startsWith('te')?'వారి పేరు చెప్పండి':lang.startsWith('hi')?'उनका नाम बताएं':'What is their name?';
  return <details ref={panel} className="tree-voice" onToggle={e=>{if(!e.currentTarget.open){prompts.enable(false);voice.cancel();setDraft(null);setNotice('');}}}>
    <summary>Fill name and relationship by voice</summary>
    <p>Say “{example}” or start with just the relationship. Keep phone numbers and email private. Your browser may process audio online.</p>
    <label style={{display:'flex',alignItems:'center',gap:8,minHeight:44}}>
      <input type="checkbox" checked={prompts.enabled} disabled={voice.listening} onChange={e=>prompts.enable(e.target.checked)}/>
      Read instructions aloud on this device
    </label>
    {prompts.warning&&<p role="status">{prompts.warning}</p>}
    {waiting&&<p role="status"><strong>{draft.relation}</strong> · {prompt}</p>}
    <div className="family-keyword-row">
      <select aria-label="Relationship voice language" value={voice.language} disabled={voice.listening||disabled}
        onChange={e=>{prompts.enable(prompts.enabled);voice.setLanguage(e.target.value);setDraft(null);setNotice('');}}>
        <option value="">Device language</option>
        {Object.entries(shortcuts).map(([code,list])=><option key={code} value={code}>{list[0]}</option>)}
      </select>
      <button type="button" disabled={disabled} onClick={()=>{
        prompts.stop();setNotice('');
        if(voice.listening){voice.cancel();return;}
        if(!waiting)setDraft(null);
        voice.start(text=>{
          voice.cancel();
          const parsed=draftFromSpeech(text,allowed,waiting?draft.relation:undefined);
          prompts.play(!parsed?'retry':parsed.name?'review':'name');
          if(parsed)setDraft(parsed);
          else if(waiting)setNotice('Please say only the name, without contact details.');
          else setNotice('Please try a family relationship followed by a name, or fill in the fields below.');
        },setNotice);
      }}>{voice.listening?'Stop listening':waiting?'Speak name':'Speak relationship and name'}</button>
    </div>
    {draft&&<div className="family-keyword-row">
      {prompts.enabled&&<button type="button" disabled={voice.listening} onClick={()=>prompts.play(waiting?'name':'review')}>Repeat instructions</button>}
      {draft.name&&<>
      <strong role="status">{draft.name} · {draft.relation}</strong>
      <button type="button" disabled={disabled||voice.listening} onClick={()=>{
        prompts.play('done');apply(draft.name,draft.relation);setDraft(null);
        setNotice('Check the details below. Nothing has been saved or sent yet.');
      }}>Use these details</button>
      <button type="button" disabled={disabled||voice.listening} onClick={()=>{prompts.play('name');setDraft({...draft,name:''});setNotice('');}}>Change name</button>
      </>}
      <button type="button" onClick={()=>{prompts.stop();voice.cancel();setDraft(null);setNotice('');}}>Discard</button>
    </div>}
    {notice&&<p role="status">{notice}</p>}
  </details>;
}
