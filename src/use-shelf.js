import {useEffect,useRef,useState} from 'react';
import {games,defaults} from './games';
import {supabase} from './backend';
const guestKey='dgc-shelf-v3';
const clean=ids=>Array.isArray(ids)?[...new Set(ids)].filter(id=>games.some(g=>g.id===id)):defaults.slice();
const read=(key,fallback)=>{try{const raw=localStorage.getItem(key);return raw===null?fallback:clean(JSON.parse(raw))}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
export function useGameShelf(user,authReady,tell){
 const uid=user?.id||null,key=uid?'dgc-shelf-v4:'+uid:guestKey;
 const [state,setState]=useState(()=>({key:guestKey,ids:read(guestKey,defaults),ready:false}));
 const queue=useRef(Promise.resolve()), current=useRef(state);
 const apply=next=>{current.current=next;setState(next)};
 const save=(owner,ids)=>{queue.current=queue.current.catch(()=>{}).then(async()=>{
  const {error}=await supabase.from('dgc_shelves').upsert({user_id:owner,game_ids:ids,updated_at:new Date().toISOString()},{onConflict:'user_id'});
  if(error)tell('Shelf saved on this device, but could not sync. '+error.message);
 }).catch(()=>tell('Shelf saved on this device, but could not sync.'))};
 useEffect(()=>{
  if(!authReady)return;
  let stopped=false;
  const local=read(key,read(guestKey,defaults));
  apply({key,ids:local,ready:!uid});
  if(uid)(async()=>{
   try{
    await queue.current;
    const {data,error}=await supabase.from('dgc_shelves').select('game_ids').eq('user_id',uid).maybeSingle();
    if(stopped)return;
    if(error)throw error;
    const ids=data?clean(data.game_ids):local;
    write(key,ids);apply({key,ids,ready:true});
    if(!data)save(uid,ids);
   }catch(e){if(!stopped){apply({key,ids:local,ready:true});tell('Could not load your synced shelf. Using the copy on this device.');}}
  })();
  return()=>{stopped=true};
 },[key,authReady]);
 function change(fn){
  const prev=current.current;
  if(prev.key!==key||!prev.ready)return;
  const ids=clean(typeof fn==='function'?fn(prev.ids):fn);
  write(key,ids);apply({key,ids,ready:true});
  if(uid)save(uid,ids);
 }
 return [state.key===key?state.ids:read(key,defaults),change,authReady&&state.key===key&&state.ready];
}
