// Foreground-only, read-only sync. iOS suspends background timers; resume on
// visibility/focus/pageshow and network recovery instead of requiring a reload.
export const SYNC_INTERVAL_MS=5000;
export function startForegroundSync(refresh,{interval=SYNC_INTERVAL_MS,immediate=true}={}){
 let stopped=false,inFlight=false,queued=false;
 const run=async()=>{
  if(stopped||document.visibilityState==='hidden'||navigator.onLine===false)return;
  if(inFlight){queued=true;return}
  inFlight=true;
  try{await refresh(()=>!stopped)}catch{}finally{
   inFlight=false;
   if(queued&&!stopped){queued=false;void run()}
  }
 };
 const signals=['focus','pageshow','online'];
 for(const signal of signals)window.addEventListener(signal,run);
 document.addEventListener('visibilitychange',run);
 const timer=window.setInterval(run,interval);
 if(immediate)void run();
 return()=>{stopped=true;window.clearInterval(timer);for(const signal of signals)window.removeEventListener(signal,run);document.removeEventListener('visibilitychange',run)};
}
