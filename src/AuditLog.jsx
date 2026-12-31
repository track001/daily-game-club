import React,{useMemo,useState,useEffect,useRef} from 'react';
import {games} from './games';
import {supabase} from './backend';
import {auditAction,auditPerson,auditSearch} from './audit-format';
import {locationLabel} from './audit-geo';
const categories=['All activity','Session','Profile','Results','Sharing','Support','Other'];
const metrics=[['accounts','Active accounts'],['sessions','Session observations'],['profiles','New profiles'],['saves','New scores saved'],['shares','Share links created'],['requests','Requests submitted'],['bugs','Bug reports'],['events','Total events']];
const gameName=id=>games.find(g=>g.id===id)?.name||id||'Game not captured';
export default function AuditLog({refresh}){
 const [search,setSearch]=useState(''),[category,setCategory]=useState('All activity'),[days,setDays]=useState(30),[actor,setActor]=useState(''),[report,setReport]=useState(null),[events,setEvents]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[offset,setOffset]=useState(0);
 const [geoOn,setGeoOn]=useState(false),[locations,setLocations]=useState({}),[geoStatus,setGeoStatus]=useState(''),[release,setRelease]=useState(''),[device,setDevice]=useState(''),[country,setCountry]=useState('');
 const worker=useRef(null),sequence=useRef(0),request=useRef(0);
 useEffect(()=>{setOffset(0);setEvents([]);setReport(null);},[days,actor,category,refresh]);
 useEffect(()=>{
  let cancelled=false; const ticket=++request.current;setLoading(true);setError('');
  supabase.rpc('dgc_admin_audit_report',{p_days:days,p_actor:actor||null,p_category:category==='All activity'?null:category,p_offset:offset}).then(({data,error})=>{
   if(cancelled||ticket!==request.current)return;
   if(error){setError(error.message);setLoading(false);return}
   setReport(data);setEvents(old=>offset?[...new Map([...old,...(data.events||[])].map(e=>[e.id,e])).values()]:(data.events||[]));setLoading(false)
  }).catch(()=>{if(!cancelled){setError('Could not load audit report.');setLoading(false)}});
  return ()=>{cancelled=true}
 },[days,actor,category,offset,refresh]);
 const ips=useMemo(()=>[...new Set(events.map(e=>e.session_ip).filter(Boolean))],[events]);
 useEffect(()=>{if(!geoOn)return;let w;
  try{w=new Worker(import.meta.env.BASE_URL+'geo/geo-worker.js');worker.current=w;w.onmessage=({data})=>{if(data.id!==sequence.current)return;if(data.error){setGeoStatus(data.error);return}setLocations(old=>({...old,...data.results}));setRelease(data.release);setGeoStatus('Ready')};w.onerror=()=>setGeoStatus('Location database could not be loaded. Disable and retry.')}
  catch{setGeoStatus('Location lookup unavailable on this browser.')}
  return()=>{w?.terminate();worker.current=null;setLocations({});setRelease('');setGeoStatus('')}
 },[geoOn]);
 useEffect(()=>{if(!geoOn||!worker.current||!ips.length)return;setGeoStatus('Loading approximate locations…');worker.current.postMessage({id:++sequence.current,ips})},[geoOn,ips]);
 const filtered=useMemo(()=>events.filter(e=>(!device||e.device===device)&&(!country||locations[e.session_ip]?.country===country)&&[auditSearch(e,games),locations[e.session_ip]?locationLabel(locations[e.session_ip]).toLowerCase():''].join(' ').includes(search.trim().toLowerCase())),[events,search,device,country,locations]);
 const date=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}catch{return 'Unknown'}};
 const users=report?.accounts||[],selected=users.find(u=>u.user_id===actor),summary=report?.summary||{}, maxActivity=Math.max(1,...(report?.activity||[]).map(d=>d.events));
 const reset=()=>{setSearch('');setDevice('');setCountry('');setActor('');setDays(30);setCategory('All activity')};
 return <section className="audit-log" aria-label="Security activity">
  <div className="audit-intro"><h3>Security & Activity</h3><p className="muted">Game Club activity, not all Google login or failed-login attempts. Counts reflect recorded events.</p></div>
  <div className="audit-filter-panel"><label>Time range<select aria-label="Audit time range" value={days} onChange={e=>{setOffset(0);setDays(+e.target.value)}}>{[1,7,30,90].map(n=><option key={n} value={n}>Last {n===1?'24 hours':n+' days'}</option>)}</select></label><label>Player<select aria-label="Filter audit by user" value={actor} onChange={e=>{setOffset(0);setActor(e.target.value)}}><option value="">All accounts</option>{actor&&!selected&&<option value={actor}>Selected account</option>}{users.map(u=><option key={u.user_id} value={u.user_id}>{u.name}{u.email?' · '+u.email:''}</option>)}</select></label><button className="outline" onClick={reset}>Reset Filters</button></div>
  {error&&<p role="alert" className="notice">Could not load security activity: {error}</p>}
  <h4 className="audit-heading">Activity overview <small>{actor?'Selected account':'All accounts'} · last {days===1?'24 hours':days+' days'}</small></h4>
  <div className="audit-summary audit-metrics">{metrics.map(([key,label])=><div key={key}><strong>{summary[key]??'–'}</strong><span>{label}</span></div>)}</div>
  {report&&<div className="audit-insights"><div><h4>Daily activity <small>UTC · recorded events</small></h4>{report.activity.length?<div className="audit-bars">{report.activity.map(d=><div key={d.day} title={d.day+': '+d.events+' events · '+d.accounts+' accounts · '+d.saves+' scores'}><span>{d.day.slice(5)}</span><i style={{width:(d.events/maxActivity*100)+'%'}}/><b>{d.events}</b></div>)}</div>:<p className="muted">No activity in this period.</p>}</div><div><h4>Most recorded games</h4>{report.games.length?report.games.map(g=><div className="audit-rank" key={g.game_id||'unknown'}><span>{gameName(g.game_id)}</span><strong>{g.saves}</strong></div>):<p className="muted">No new scores in this period.</p>}</div></div>}
  <div className="audit-geo-panel"><div><h4>Approximate IP locations</h4><p className="muted">Optional 57 MB download. Lookup stays on your device. No IP addresses are sent to a geolocation provider. VPNs and mobile networks may show a different city.</p><small><a href="https://db-ip.com/" target="_blank" rel="noreferrer">IP Geolocation by DB-IP</a>{release?' · database '+release:''}</small></div><button className="outline" onClick={()=>{setCountry('');setGeoOn(v=>!v)}}>{geoOn?'Disable Locations':'Load Locations'}</button>{geoStatus&&<p role="status">{geoStatus}</p>}</div>
  <h4 className="audit-heading">Event log</h4>
  <div className="audit-filters"><input type="search" aria-label="Search audit log" placeholder="Search username, email, action, location or IP" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter audit activity" value={category} onChange={e=>{setOffset(0);setCategory(e.target.value)}}>{categories.map(c=><option key={c}>{c}</option>)}</select><select aria-label="Filter by device on loaded events" value={device} onChange={e=>setDevice(e.target.value)}><option value="">All devices</option>{[...new Set(events.map(e=>e.device).filter(Boolean))].sort().map(d=><option key={d}>{d}</option>)}</select>{geoOn&&<select aria-label="Filter country on loaded events" value={country} onChange={e=>setCountry(e.target.value)}><option value="">All countries</option>{[...new Set(events.map(e=>locations[e.session_ip]?.country).filter(Boolean))].sort().map(c=><option key={c}>{c}</option>)}</select>}</div>
  <p className="muted audit-count" aria-live="polite">{filtered.length} shown · {events.length} loaded of {report?.total??'–'} matching events. Search, device and country filter loaded events only. Overview uses the date and player filters.</p>
  <p className="muted">Network coverage on loaded events: {events.filter(e=>e.session_ip).length} with IP · {ips.length} distinct IPs · {events.filter(e=>!e.session_ip).length} unavailable.</p>
  {filtered.map(e=>{const a=auditAction(e.event_type),name=auditPerson(e),game=e.game_id&&gameName(e.game_id);return <article className="support-card audit-card" key={e.id} data-category={a.tone}>
    <div className="audit-card-top"><span className={'audit-chip '+a.tone}>{a.category}</span><time dateTime={e.event_at}>{date(e.event_at)}</time></div><h4>{a.label}</h4>
    {game&&<p className="audit-context">{game}{e.puzzle_date?' · '+e.puzzle_date:''}</p>}{e.action_detail&&<p className="audit-context">{e.action_detail}</p>}
    <div className="audit-person"><span className="audit-avatar" aria-hidden="true">{name==='Account without a profile'?'?':name.slice(0,1).toUpperCase()}</span><div><strong>{name}</strong>{e.actor_name&&e.username&&e.actor_name!==e.username&&<small>Now known as {e.username}</small>}{e.email&&<small>{e.email}</small>}</div></div>
    <div className="audit-network"><div><span>Auth session IP</span><strong className="audit-ip">{e.session_ip||'Not available'}</strong></div><div><span>Device / Browser</span><strong>{[e.device,e.browser].filter(Boolean).join(' · ')||'Not available'}</strong></div><div><span>Approximate location</span><strong>{!e.session_ip?'Not collected':!geoOn?'Not collected':Object.hasOwn(locations,e.session_ip)?locationLabel(locations[e.session_ip]):'Lookup pending'}</strong>{e.time_zone&&<small>Profile time zone: {e.time_zone}</small>}</div></div>
    <details className="audit-details"><summary>Technical details</summary><dl><dt>Account ID</dt><dd><code>{e.user_id}</code></dd><dt>Database event</dt><dd><code>{e.event_type}</code></dd><dt>Event timestamp (UTC)</dt><dd>{e.event_at}</dd><dt>Event ID</dt><dd>{e.id}</dd>{e.session_updated_at&&<><dt>Auth session last updated</dt><dd>{date(e.session_updated_at)}</dd></>}</dl></details>
  </article>})}
  {loading?<p className="muted">Loading security activity…</p>:!filtered.length&&!error&&<p className="empty">{events.length?'No matching events.':'No events in this period.'}</p>}
  {!loading&&events.length<(report?.total||0)&&<button className="outline" onClick={()=>setOffset(events.length)}>Load More Events</button>}
  <p className="muted audit-privacy">IP and device describe the matching authentication session's latest available metadata, not the exact network at every action. Older or expired sessions may have no data. Approximate location is not proof of physical presence. Visible only to authorized administrators.</p>
 </section>
}
