(function(){
 'use strict';
 const queue=globalThis.DGCQueue,dock=globalThis.DGCDock;
 let last='';
 async function sync(){try{
  const items=(await queue.list()).filter(x=>!x.reviewed&&!x.dismissed);
  const key=items.map(x=>x.game+x.date+x.raw).join('|');if(key===last)return;last=key;dock.render(items,'club')
 }catch{}}
 queue.listen(sync);window.addEventListener('pageshow',sync);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});sync();
})();
