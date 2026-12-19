'use client';
import {useRef,useState} from 'react';
import {androidRelease} from '../lib/mobile-download';
export default function ShareDownload(){
 const [status,setStatus]=useState('');
 const link=useRef<HTMLInputElement>(null);
 function selectLink(){
   link.current?.focus();
   link.current?.select();
   setStatus('Link selected. Use Copy on your device or press Ctrl+C or Command+C.');
 }
 async function copy(){
   try{
     await navigator.clipboard.writeText(androidRelease.downloadPageUrl);
     setStatus('Download link copied.');
   }catch{
     selectLink();
   }
 }
 async function share(){
   if(!navigator.share)return copy();
   setStatus('');
   try{
     await navigator.share({title:'MyAaptha for Android and iPhone',text:'Get the Android beta or open MyAaptha on iPhone.',url:androidRelease.downloadPageUrl});
   }catch(error){
     if((error as DOMException)?.name!=='AbortError')selectLink();
   }
 }
 return <div className="download-share">
   <div>
     <button type="button" onClick={copy}>Copy download link</button>
     <button type="button" onClick={share}>Share link</button>
     <a href={androidRelease.qrImage} download="MyAaptha-Android-download-QR.png">Save QR code</a>
   </div>
   <label>Share this page<input ref={link} readOnly value={androidRelease.downloadPageUrl} onFocus={event=>event.currentTarget.select()}/></label>
   <p role="status" aria-live="polite">{status}</p>
 </div>;
}
