import {useEffect,useRef,useState} from 'react';

type Recognition={
 lang:string;continuous:boolean;interimResults:boolean;
 start():void;abort():void;stop():void;
 onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
 onerror:()=>void;onend:()=>void;
};
type SpeechWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};

export function useVoice(){
 const current=useRef<Recognition|null>(null);
 const [supported,setSupported]=useState(false);
 const [listening,setListening]=useState(false);
 const [spoken,setSpoken]=useState(false);
 const [language,setLanguage]=useState('');
 function cancel(){
  const session=current.current;
  current.current=null;
  session?.abort();
  setListening(false);setSpoken(false);
 }
 useEffect(()=>{
  const w=window as SpeechWindow;
  setSupported(!!(w.SpeechRecognition||w.webkitSpeechRecognition));
  function hide(){if(document.hidden)cancel();}
  document.addEventListener('visibilitychange',hide);
  return ()=>{
   document.removeEventListener('visibilitychange',hide);
   const session=current.current;
   current.current=null;session?.abort();
  };
 },[]);

 function start(receive:(text:string)=>void,fail:(reason:string)=>void){
  const w=window as SpeechWindow;
  const Recognition=w.SpeechRecognition||w.webkitSpeechRecognition;
  if(!Recognition||current.current)return;
  const error=()=>{
   cancel();
   fail('Voice input stopped. Check microphone permission and language support, or type your message.');
  };
  try{
   const session=new Recognition();
   current.current=session;
   session.lang=language||navigator.language;
   session.continuous=false;session.interimResults=false;
   session.onresult=event=>{
    if(current.current!==session)return;
    const text=Array.from(event.results,r=>r[0].transcript).join(' ').trim();
    if(!text||text.length>2000){cancel();fail('Try a shorter voice message.');return;}
    receive(text);setSpoken(true);
   };
   session.onerror=()=>{if(current.current===session)error();};
   session.onend=()=>{if(current.current===session){current.current=null;setListening(false);}};
   setListening(true);session.start();
  }catch{error();}
 }
 return {supported,listening,spoken,language,setLanguage,start,cancel,stop:()=>current.current?.stop()};
}
