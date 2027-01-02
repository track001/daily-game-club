import React,{useEffect,useRef,useState} from 'react';
import {supabase} from './backend';
import {startForegroundSync} from './foreground-sync';
import {activeZone} from './time-zone';
import {activityDescription,inboxTimestamp,INBOX_PAGE_SIZE,requestStatus} from './inbox-format';
import AuditLog from './AuditLog';

const kindLabel=kind=>({game:'Game request',bug:'Bug report',help:'Help request'})[kind]||'Message';
function Timestamp({value,zone}){return <time className="inbox-time" dateTime={value||undefined}>{inboxTimestamp(value,zone)}</time>}
function Pagination({page,more,onPage,loading}){return (page>0||more)&&<div className="inbox-pagination" aria-label="Inbox pages"><button className="outline" disabled={page===0||loading} onClick={()=>onPage(page-1)}>Newer</button><span>Page {page+1}</span><button className="outline" disabled={!more||loading} onClick={()=>onPage(page+1)}>Older</button></div>}

export default function SupportInbox({admin=false,user,onRequest,onFriends,initialView='messages',zone:preference}){
 const zone=activeZone(preference);
 const [requests,setRequests]=useState([]),[activity,setActivity]=useState([]),[auditRefresh,setAuditRefresh]=useState(0);
 const [tab,setTab]=useState(admin?'mail':initialView),[reply,setReply]=useState({}),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [loading,setLoading]=useState(true),[ready,setReady]=useState(false),[mailPage,setMailPage]=useState(0),[activityPage,setActivityPage]=useState(0),[more,setMore]=useState(false),[sending,setSending]=useState(null);
 const requestSeq=useRef(0);
 const page=tab==='activity'?activityPage:mailPage;
 function selectTab(next){setTab(next);setNotice('');setError('');setReady(false);setLoading(true);setMore(false)}
 useEffect(()=>{if(!admin&&tab!==initialView)selectTab(initialView)},[initialView,admin]);
 async function load({quiet=false,live=()=>true}={}){
  if(tab==='audit'&&admin){if(!quiet)setAuditRefresh(x=>x+1);setLoading(false);return}
  const seq=++requestSeq.current;
  if(!quiet)setLoading(true);
  try{
   let response;
   if(tab==='activity'){
    response=await supabase.rpc('dgc_friend_activity',{p_limit:INBOX_PAGE_SIZE+1,p_offset:page*INBOX_PAGE_SIZE});
   }else{
    let q=supabase.from('dgc_requests').select('id,user_id,name,url,details,kind,status,created_at,dgc_request_replies(id,body,created_at)');
    // An admin's personal inbox is scoped to the administrator's own submissions, too.
    if(!admin)q=q.eq('user_id',user.id);
    response=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*INBOX_PAGE_SIZE,page*INBOX_PAGE_SIZE+INBOX_PAGE_SIZE);
   }
   if(seq!==requestSeq.current||!live())return;
   if(response.error)throw response.error;
   let items=Array.isArray(response.data)?response.data:[];
   if(admin&&tab==='mail'&&items.length){
    const senders=await supabase.rpc('dgc_admin_inbox_senders',{p_requests:items.map(r=>r.id)});
    if(seq!==requestSeq.current||!live())return;
    // If the optional sender-label fetch fails, messages remain readable and replyable.
    const names=new Map((Array.isArray(senders.data)?senders.data:[]).map(row=>[row.request_id,row.player_name]));
    items=items.map(r=>({...r,player_name:names.get(r.id)}));
   }
   setMore(items.length>INBOX_PAGE_SIZE);
   if(tab==='activity')setActivity(items.slice(0,INBOX_PAGE_SIZE));else setRequests(items.slice(0,INBOX_PAGE_SIZE));
   setError('');setReady(true);
  }catch(e){if(seq===requestSeq.current&&live())setError(e.message||'Could not load your inbox. Try Refresh.')}
  finally{if(seq===requestSeq.current&&live())setLoading(false)}
 }
 useEffect(()=>{
  setReady(false);setLoading(tab!=='audit');setMore(false);setError('');
  const stop=startForegroundSync(live=>load({quiet:true,live}));return()=>{stop();requestSeq.current++};
 },[user.id,admin,tab,page]);
 async function respond(r){
  const body=(reply[r.id]||'').trim();if(!body||sending||!admin)return;
  setSending(r.id);setNotice('');
  try{
   const {error}=await supabase.from('dgc_request_replies').insert({request_id:r.id,body});if(error)throw error;
   const update=await supabase.from('dgc_requests').update({status:'replied'}).eq('id',r.id);
   setNotice(update.error?'Reply delivered; status update failed.':'Reply delivered to the player’s inbox.');
   setReply(s=>({...s,[r.id]:''}));await load();
  }catch(e){setNotice(e.message||'Could not send reply.')}finally{setSending(null)}
 }
 async function email(r){const {data,error}=await supabase.rpc('dgc_request_email',{p_request:r.id});if(error||!data){setNotice('No email address available for this request.');return}location.href='mailto:'+encodeURIComponent(data)+'?subject='+encodeURIComponent('Daily Game Club: '+r.name)+'&body='+encodeURIComponent(reply[r.id]||'')}
 async function changeStatus(r){
  const{error}=await supabase.from('dgc_requests').update({status:r.status==='closed'?'open':'closed'}).eq('id',r.id);
  if(error)setNotice(error.message);else await load();
 }
 const title=admin?'Developer Console':'My Inbox';
 const filters=admin?[['mail','Request Inbox'],['audit','Security & Audit']]:[['messages','Sent Messages'],['activity','Friend Activity']];
 return <section className="support-inbox">
  <div className="section-head"><div><h2>{title}</h2><p>{admin?'Review player requests and Game Club security activity.':'Your private messages to Ti, developer replies, and friendship history.'}</p></div><button className="outline" onClick={()=>load()} disabled={loading}>Refresh</button></div>
  <nav className="inbox-tabs" aria-label={admin?'Developer console views':'My inbox views'}>{filters.map(([id,label])=><button key={id} className={tab===id?'current':'outline'} aria-pressed={tab===id} onClick={()=>tab!==id&&selectTab(id)}>{label}</button>)}</nav>
  {notice&&<p role="status" className="notice">{notice}</p>}{error&&<p role="alert" className="notice">{error}</p>}
  {tab==='audit'&&admin?<AuditLog refresh={auditRefresh}/>:tab==='activity'?<>
    <div className="inbox-intro"><div><h3>Friend Activity</h3><p>Requests sent and received, accepted requests, and accepted invitations. Only your own activity is visible to you.</p></div><button className="outline" onClick={onFriends}>Manage Friends</button></div>
    {!ready&&loading&&<p role="status" className="muted">Loading friend activity…</p>}
    {ready&&<div className="friend-timeline">{activity.map(event=>{const info=activityDescription(event);return <article className={'activity-event '+info.tone} key={event.id}><span className="activity-dot" aria-hidden="true"/><div><h4>{info.title}</h4><p>{info.detail}</p><Timestamp value={event.event_at} zone={zone}/></div></article>})}{!activity.length&&<p className="empty">No friend activity yet. Add or invite a friend to get started.</p>}</div>}
    <Pagination page={activityPage} more={more} loading={loading} onPage={setActivityPage}/>
  </>:<>
    {!admin&&<div className="request-buttons inbox-requests"><button className="outline game-request" onClick={()=>onRequest('game')}>Request a Game</button><button className="outline bug-request" onClick={()=>onRequest('bug')}>Report a Bug</button><button className="outline help-request" onClick={()=>onRequest('help')}>Help Request</button></div>}
    <p className="inbox-privacy muted">{admin?'Replies sent here are delivered to the submitting player’s personal inbox.':'Messages and replies are private between you and the developer. Replies sent separately by email appear in your email, not automatically here.'}</p>
    {!ready&&loading&&<p role="status" className="muted">Loading messages…</p>}
    {ready&&<div className="inbox-threads">{requests.map(r=>{const responses=[...(r.dgc_request_replies||[])].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));return <article className="support-card inbox-thread" key={r.id}>
      <div className="support-card-head"><div><small>{kindLabel(r.kind)}</small><h3>{r.name}</h3></div><span className={'status-pill '+r.status}>{requestStatus(r.status)}</span></div>
      <div className="inbox-message original-message"><div className="inbox-message-head"><strong>{admin?(r.player_name||'Player message'):'You sent'}</strong><Timestamp value={r.created_at} zone={zone}/></div><p>{r.details}</p>{r.url&&r.kind==='game'&&<p className="submitted-url"><small>Submitted URL (unverified)</small><span>{r.url}</span></p>}</div>
      {responses.map(p=><div className="support-reply inbox-message" key={p.id}><div className="inbox-message-head"><strong>{admin?'Developer reply':'Ti · Developer'}</strong><Timestamp value={p.created_at} zone={zone}/></div><p>{p.body}</p></div>)}
      {!responses.length&&<p className="muted inbox-awaiting">{r.status==='closed'?'Closed without an in-app reply.':'No in-app reply yet.'}</p>}
      {admin&&<><textarea aria-label={'Reply to '+r.name} placeholder="Write a response" value={reply[r.id]||''} maxLength={3000} onChange={e=>setReply(s=>({...s,[r.id]:e.target.value}))}/><div className="workspace-actions"><button className="primary" disabled={!!sending||!(reply[r.id]||'').trim()} onClick={()=>respond(r)}>{sending===r.id?'Sending…':'Reply in Inbox'}</button><button className="outline" onClick={()=>email(r)}>Compose Email</button><button className="outline" disabled={!!sending} onClick={()=>changeStatus(r)}>{r.status==='closed'?'Reopen':'Close Request'}</button></div></>}
    </article>})}{!requests.length&&<p className="empty">{admin?'No player requests yet.':'No messages yet. When you send a request or report a bug, it will appear here.'}</p>}</div>}
    <Pagination page={mailPage} more={more} loading={loading} onPage={setMailPage}/>
  </>}
 </section>
}
