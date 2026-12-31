import React,{useMemo,useState} from 'react';
import {games} from './games';
import {auditAction,auditPerson,auditSearch} from './audit-format';
const categories=['All activity','Session','Profile','Results','Sharing','Support','Other'];
export default function AuditLog({events,loading,limited,error}){
 const [search,setSearch]=useState(''),[category,setCategory]=useState('All activity');
 const filtered=useMemo(()=>events.filter(e=>(category==='All activity'||auditAction(e.event_type).category===category)&&auditSearch(e,games).includes(search.trim().toLowerCase())),[events,search,category]);
 const date=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}catch{return 'Unknown'}};
 return <section className="audit-log" aria-label="Security activity">
  <div className="audit-intro"><h3>Activity log</h3><p className="muted">Latest 100 Game Club events. Session observations indicate an authenticated session reached this site, not every login attempt.</p></div>
  {limited&&<p className="notice">Expanded audit details are not available yet. Showing the existing audit records only.</p>}
  {error&&<p role="alert" className="notice">Could not load security activity: {error}</p>}
  <div className="audit-summary"><div><strong>{events.length}</strong><span>Events</span></div><div><strong>{new Set(events.map(e=>e.user_id)).size}</strong><span>Accounts</span></div><div><strong>{events.filter(e=>auditAction(e.event_type).category==='Session').length}</strong><span>Sessions</span></div></div>
  <div className="audit-filters"><input type="search" aria-label="Search audit log" placeholder="Search username, email, action or IP" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter audit activity" value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
  <p className="muted audit-count" aria-live="polite">{filtered.length} of {events.length} events · most recent first</p>
  {filtered.map(e=>{const a=auditAction(e.event_type),name=auditPerson(e),game=games.find(g=>g.id===e.game_id)?.name||e.game_id;return <article className="support-card audit-card" key={e.id} data-category={a.tone}>
    <div className="audit-card-top"><span className={'audit-chip '+a.tone}>{a.category}</span><time dateTime={e.event_at}>{date(e.event_at)}</time></div>
    <h4>{a.label}</h4>
    {game&&<p className="audit-context">{game}{e.puzzle_date?' · '+e.puzzle_date:''}</p>}
    {e.action_detail&&<p className="audit-context">{e.action_detail}</p>}
    <div className="audit-person"><span className="audit-avatar" aria-hidden="true">{name==='Account without a profile'?'?':name.slice(0,1).toUpperCase()}</span><div><strong>{name}</strong>{e.actor_name&&e.username&&e.actor_name!==e.username&&<small>Now known as {e.username}</small>}{e.email&&<small>{e.email}</small>}</div></div>
    <div className="audit-network"><div><span>Auth session IP</span><strong className="audit-ip">{e.session_ip||'Not available'}</strong></div><div><span>Device / Browser</span><strong>{[e.device,e.browser].filter(Boolean).join(' · ')||'Not available'}</strong></div><div><span>Location</span><strong>Not collected</strong>{e.time_zone&&<small>Profile time zone: {e.time_zone}</small>}</div></div>
    <details className="audit-details"><summary>Technical details</summary><dl><dt>Account ID</dt><dd><code>{e.user_id}</code></dd><dt>Database event</dt><dd><code>{e.event_type}</code></dd><dt>Event timestamp (UTC)</dt><dd>{e.event_at}</dd><dt>Event ID</dt><dd>{e.id}</dd>{e.session_updated_at&&<><dt>Auth session last updated</dt><dd>{date(e.session_updated_at)}</dd></>}</dl></details>
  </article>})}
  {loading&&!events.length?<p className="muted">Loading security activity…</p>:!filtered.length&&!error&&<p className="empty">{events.length?'No matching events.':'No events yet.'}</p>}
  <p className="muted audit-privacy">IP and device describe the matching authentication session's latest available metadata, not the exact network at every action. Older or expired sessions may have no data. Location is not inferred from IP or a profile time zone. Visible only to authorized administrators.</p>
 </section>
}
