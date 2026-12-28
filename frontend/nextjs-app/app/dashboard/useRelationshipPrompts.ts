import {useCallback,useEffect,useRef,useState} from 'react';

const instructions={
  en:{name:'What is their name? Select Speak name to continue.',review:'Review the name and relationship. Choose Use these details or Change name.',retry:'Please try again without contact details.',done:'Check the form before saving. Nothing has been sent.'},
  te:{name:'వారి పేరు చెప్పండి. కొనసాగించడానికి పేరు చెప్పే బటన్ నొక్కండి.',review:'పేరు మరియు బంధాన్ని తనిఖీ చేయండి. వివరాలను వాడండి లేదా పేరు మార్చండి.',retry:'ఫోన్ నంబర్ లేదా ఈమెయిల్ లేకుండా మళ్లీ ప్రయత్నించండి.',done:'సేవ్ చేసే ముందు వివరాలను తనిఖీ చేయండి. ఇంకా ఏమీ పంపలేదు.'},
  hi:{name:'उनका नाम बताएं। आगे बढ़ने के लिए नाम बोलने का बटन दबाएं।',review:'नाम और रिश्ता जांचें। इन विवरणों का उपयोग करें या नाम बदलें।',retry:'फ़ोन नंबर या ईमेल के बिना फिर कोशिश करें।',done:'सहेजने से पहले विवरण जांचें। अभी कुछ नहीं भेजा गया है।'}
};
type Step=keyof typeof instructions.en;

export function useRelationshipPrompts(locale:string){
  const [enabled,setEnabled]=useState(false);
  const [warning,setWarning]=useState('');
  const current=useRef<SpeechSynthesisUtterance|null>(null);
  const stop=useCallback(()=>{
    if(!current.current)return;
    current.current=null;
    window.speechSynthesis?.cancel();
  },[]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop();};
    document.addEventListener('visibilitychange',hide);
    return ()=>{document.removeEventListener('visibilitychange',hide);stop();};
  },[stop]);

  function play(step:Step){
    stop();
    if(!enabled||document.hidden)return;
    const language=locale.startsWith('te')?'te':locale.startsWith('hi')?'hi':'en';
    const unavailable='No matching on-device voice is available. Follow the prompts on screen.';
    try{
      const synth=window.speechSynthesis;
      const local=synth?.getVoices().find(v=>v.localService&&v.lang.split(/[-_]/)[0]===language);
      if(!local){setWarning(unavailable);return;}
      const speech=new SpeechSynthesisUtterance(instructions[language][step]);
      speech.voice=local;
      speech.lang=local.lang;
      speech.onend=()=>{if(current.current===speech)current.current=null;};
      speech.onerror=()=>{if(current.current===speech){current.current=null;setWarning(unavailable);}};
      current.current=speech;
      setWarning('');
      synth.speak(speech);
    }catch{current.current=null;setWarning(unavailable);}
  }
  return {enabled,warning,play,stop,enable:(value:boolean)=>{stop();setWarning('');setEnabled(value);}};
}
