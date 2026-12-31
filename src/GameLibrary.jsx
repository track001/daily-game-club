import React,{useEffect,useRef,useState} from 'react';
import {games,sourceFor} from './games';
import {gameLaunchUrl,officialAppStoreFor} from './game-security';
import GameSource from './GameSource';
const alphabetical=[...games].sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'}));
const tags=['All',...new Set(games.flatMap(g=>[g.type,...g.tags]).sort((a,b)=>a.localeCompare(b)))];
export default function GameLibrary({chosen,ready,onToggle,onClose,results,pending,GameIcon}){
 const [query,setQuery]=useState(''),[tag,setTag]=useState('All'),[duration,setDuration]=useState('All'),[savedOnly,setSavedOnly]=useState(false);
 const closeRef=useRef(null);
 useEffect(()=>{const original=document.activeElement;closeRef.current?.focus({preventScroll:true});const escape=e=>{if(e.key==='Escape')onClose()};document.addEventListener('keydown',escape);return()=>{document.removeEventListener('keydown',escape);original?.focus?.({preventScroll:true})}},[]);
 const history=[...results,...(pending?[pending]:[])];
 const lastPlayed=g=>history.filter(r=>r.game_id===g.id).map(r=>r.played_on).sort().at(-1);
 const date=d=>d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'N/A';
 const list=alphabetical.filter(g=>(!savedOnly||chosen.includes(g.id))&&(tag==='All'||g.type===tag||g.tags.includes(tag))&&(duration==='All'||(duration==='quick'?g.minutes[1]<=5:g.minutes[1]>5))&&[g.name,g.description,sourceFor(g).name,...g.tags,...(g.aliases||[])].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="modal-backdrop library-backdrop" onClick={onClose}><section className="modal library-panel" role="dialog" aria-modal="true" aria-label="Game library" onClick={e=>e.stopPropagation()}>
  <div className="library-header"><button className="close" ref={closeRef} onClick={onClose} aria-label="Close game library">×</button><h2>Game Library</h2><p className="muted">Star games to add them to your daily shelf. Unstar to remove.</p>
   <div className="library-filters"><input type="search" aria-label="Search game library" placeholder="Search the game library" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter library by category" value={tag} onChange={e=>setTag(e.target.value)}>{tags.map(t=><option key={t}>{t}</option>)}</select><select aria-label="Filter library by game length" value={duration} onChange={e=>setDuration(e.target.value)}><option value="All">Any length</option><option value="quick">Up to 5 min</option><option value="long">Over 5 min</option></select></div><div className="library-meta"><span>{list.length} of {games.length} games · A–Z</span><label><input type="checkbox" checked={savedOnly} onChange={e=>setSavedOnly(e.target.checked)}/> On my shelf</label></div>
  </div>
  <div className="library-grid">{list.map(g=>{const starred=chosen.includes(g.id),url=gameLaunchUrl(g),appStore=officialAppStoreFor(g);return <article className="library-tile" data-library-game={g.id} style={{'--accent':g.color}} key={g.id}><GameIcon game={g}/><div className="library-detail"><h3>{url?<a className="library-game-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Play ${g.name} (opens in a new tab)`}>{g.name}</a>:g.name}</h3><GameSource game={g}/>{!url&&<span className="security-chip">Web play paused · security review</span>}{appStore&&<a className="official-app-link outline" href={appStore} target="_blank" rel="noopener noreferrer">Official iPhone/iPad App</a>}<div className="tags">{g.tags.slice(0,3).map(t=><span key={t}>{t}</span>)}</div><p>{g.description}</p><div className="library-facts"><span>◷ {g.minutes.join('–')} min</span><span>Last played: <strong>{date(lastPlayed(g))}</strong></span></div></div><button className={'favorite '+(starred?'on-shelf':'')} disabled={!ready} aria-pressed={starred} aria-label={starred?'Remove '+g.name+' from shelf':'Add '+g.name+' to shelf'} title={starred?'Remove from shelf':'Add to shelf'} onClick={()=>onToggle(g.id)}>{starred?'★':'☆'}</button></article>})}</div>
  {!list.length&&<p className="empty">No matches. Try another search or filter.</p>}
  <div className="library-bottom"><span>{chosen.length} games on your shelf</span><button className="primary" onClick={onClose}>Done</button></div>
 </section></div>
}
