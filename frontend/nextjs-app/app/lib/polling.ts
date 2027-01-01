/** One request at a time; paused in hidden tabs; jitter avoids synchronized bursts. */
export function startPolling(task:()=>Promise<void>,interval:number):()=>void{
  let stopped=false,running=false,timer:ReturnType<typeof setTimeout>|undefined,failures=0;
  let offline=typeof navigator!=='undefined'&&navigator.onLine===false;
  const pause=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
  const ready=()=>!offline&&document.visibilityState==='visible';
  const tick=async()=>{
    if(stopped||running||!ready())return;
    pause();
    running=true;
    try{await task();failures=0;}catch{failures=Math.min(failures+1,4);}
    running=false;
    if(!stopped&&ready())timer=setTimeout(tick,interval*Math.pow(2,failures)*(0.9+Math.random()*0.2));
  };
  const resume=()=>{
    if(!ready()){pause();return;}
    if(failures===0||timer===undefined)void tick();
  };
  const disconnect=()=>{offline=true;pause();};
  const reconnect=()=>{offline=false;void tick();};
  window.addEventListener('offline',disconnect);
  window.addEventListener('focus',resume);
  window.addEventListener('online',reconnect);
  document.addEventListener('visibilitychange',resume);
  void tick();
  return()=>{stopped=true;pause();window.removeEventListener('offline',disconnect);window.removeEventListener('focus',resume);window.removeEventListener('online',reconnect);document.removeEventListener('visibilitychange',resume);};
}
