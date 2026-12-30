(function(root){
 'use strict';
 const api=root.browser||root.chrome, core=root.DGC;
 const storage=api.storage.local;
 async function list(){
  const all=await storage.get(null);
  return Object.entries(all).filter(([k,v])=>k.startsWith('dgc-capture:')&&core.valid(v)).map(([,v])=>v).filter(v=>Date.now()-v.capturedAt<7*86400000).sort((a,b)=>b.capturedAt-a.capturedAt);
 }
 async function store(item){
  if(!core.valid(item))return false;
  const k=core.key(item), old=(await storage.get(k))[k];
  if(old&&(old.dismissed||old.raw===item.raw))return false;
  // Retain the first result; add subsequently rendered explicit badges only.
  if(old&&(old.raw.split('\n')[1]!==item.raw.split('\n')[1]||!old.raw.split('\n').every(l=>item.raw.split('\n').includes(l))))return false;
  await storage.set({[k]:{...item,capturedAt:old?.capturedAt||item.capturedAt,reviewed:old?.reviewed||false}});
  const all=await storage.get(null), expired=Object.entries(all).filter(([k,v])=>k.startsWith('dgc-capture:')&&(!core.valid(v)||Date.now()-v.capturedAt>=7*86400000)).map(([k])=>k);
  if(expired.length)await storage.remove(expired);
  return true;
 }
 async function reviewed(item){const k=core.key(item);const old=(await storage.get(k))[k];if(old&&core.valid(old))await storage.set({[k]:{...old,reviewed:true}})}
 async function dismiss(item){const k=core.key(item);const old=(await storage.get(k))[k];if(old&&core.valid(old))await storage.set({[k]:{...old,dismissed:true,raw:core.TITLES[old.game]+' #'+core.expected(old.game,old.date)}})}
 root.DGCQueue=Object.freeze({list,store,reviewed,dismiss,listen:fn=>api.storage.onChanged.addListener(fn)});
})(globalThis);
