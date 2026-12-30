(function(){
 'use strict';
 const core=globalThis.DGC, queue=globalThis.DGCQueue,dock=globalThis.DGCDock;
 let timer=0,stopped=false,scanning=false;
 async function scan(){
  if(scanning||stopped||document.visibilityState==='hidden'||!core.gameFor(location.href))return;
  scanning=true;try{
  // Observe visible result panels first; fall back only to the visible main game.
  const regions=[...document.querySelectorAll('[role="dialog"],dialog[open],main,[role="main"]')].filter(el=>el.getClientRects().length);
  if(!regions.length&&document.body)regions.push(document.body);
  for(const el of regions){
   const item=core.capture(location.href,el.innerText||'');
   if(item){try{if(await queue.store(item))dock.render([item],'publisher')}catch{/* keep the game page undisturbed */}return}
  }
  }finally{scanning=false}
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(scan,40)}
 const observer=new MutationObserver(schedule);observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
 document.addEventListener('visibilitychange',schedule);window.addEventListener('pageshow',schedule);
 // Scan when returning to an existing SPA game from another route.
 const interval=setInterval(()=>{if(document.visibilityState==='visible')scan()},1800);
 window.addEventListener('pagehide',e=>{if(!e.persisted){stopped=true;clearTimeout(timer);clearInterval(interval);observer.disconnect()} });
 schedule();
})();
