// Development-only browser regression check. Uses a fresh local guest profile,
// serves the production build locally, and blocks third-party network requests.
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import pngjs from 'pngjs';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,join} from 'node:path';
import {resultFixtures} from '../tests/library-fixtures.js';
import {validateResult} from '../src/result-format.js';
import {pausedGames} from '../src/game-security.js';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const candidates=[process.env.CHROME_BIN,'google-chrome','google-chrome-stable','chromium','chromium-browser'].filter(Boolean);
const chrome=candidates.find(bin=>spawnSync(bin,['--version'],{stdio:'ignore',timeout:5000}).status===0);
if(!chrome){console.log('SKIP: no working Chrome/Chromium executable.');process.exit(0)}
const profile=await mkdtemp(join(tmpdir(),'dgc-layout-'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const root=resolve('dist');
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/daily-game-club\//,'');
  const file=resolve(root,path||'index.html');if(!file.startsWith(root+'/'))throw Error('bad path');
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.statusCode=404;res.end('not found')}
});
let proc,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/daily-game-club/';
 proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let port;for(let i=0;i<250;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await pause(100)}}
 assert.ok(port,'headless Chrome failed to start');
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})});
 let seq=0;const pending=new Map();
 ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(!msg.id)return;const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result)});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},12000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
 await send('Page.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 const games=['krillion','overwatchdle','queens','zip','wordle','travle','cruxle','pinpoint','tango'];
 let seed;
 async function load(count,width){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<=520});
  if(seed)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed});
  seed=(await send('Page.addScriptToEvaluateOnNewDocument',{source:'try{localStorage.setItem("dgc-shelf-v3",'+JSON.stringify(JSON.stringify(games.slice(0,count)))+')}catch{}'})).identifier;
  const url=base+'?layout='+width+'-'+count;
  await send('Page.navigate',{url});
  let ready=false;
  for(let i=0;i<80;i++){if(await evaluate('location.href === '+JSON.stringify(url)+' && document.readyState === "complete" && document.querySelectorAll(".game-grid > .game-card").length === '+count+' && document.querySelector(".game-grid").getBoundingClientRect().width>0')){ready=true;break}await pause(75)}
  assert.ok(ready,'shelf did not render at '+width+' / '+count);
  await evaluate('document.fonts.ready.then(()=>true)');
  const metric=await evaluate(`(()=>{const g=document.querySelector('.game-grid'),gbox=g.getBoundingClientRect();
   const cards=[...g.querySelectorAll(':scope > .game-card')].map(c=>{const r=c.getBoundingClientRect(),title=c.querySelector('h3'),t=title.getBoundingClientRect(),s=getComputedStyle(title),lh=parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.2;return {name:title.textContent.trim(),left:r.left,right:r.right,width:r.width,top:r.top,titleLines:Math.round(t.height/lh),innerOverflow:c.scrollWidth>c.clientWidth+2}});
   return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,gridLeft:gbox.left,gridRight:gbox.right,gridWidth:gbox.width,columns:getComputedStyle(g).gridTemplateColumns.split(/\\s+/).length,cards,overflow:[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+2).slice(0,12).map(el=>({class:el.className?.baseVal||el.className,right:el.getBoundingClientRect().right}))}})()`);
  assert.ok(metric.documentWidth<=metric.viewport+2,'page overflow '+width+' / '+count+' '+JSON.stringify(metric));
  assert.equal(metric.columns,width<=520?1:width<=1000?2:12,'implicit columns at '+width+' / '+count);
  for(const c of metric.cards){
   assert.ok(c.left>=metric.gridLeft-2&&c.right<=metric.gridRight+2,'card outside shelf '+c.name);
   if(width<=520){assert.ok(Math.abs(c.width-metric.gridWidth)<2,'card not full width '+width+' / '+count+' '+JSON.stringify(c));assert.equal(c.titleLines,1,'unnecessary title wrapping '+width+' / '+c.name);assert.ok(!c.innerOverflow,'card content overflow '+c.name)}
  }
  console.log('PASS', width+'px', count+' games', metric.columns+' columns', 'card widths '+metric.cards.map(c=>Math.round(c.width)).join(', '));
 }
 for(const width of [320,375,390,402,430,520,521,768,800,801,1000,1001,1024,1366])await load(4,width);
 for(const count of [1,2,3,5,7,9])await load(count,390);
 for(const count of [1,3,5,9])await load(count,768);

 console.log('Responsive shelf checks passed in isolated Chromium.');
 // Full library workflow with local fake authenticated session + in-memory HTTP fixtures.
 // The fetch mock intercepts ONLY the Supabase origin; no production scores, users or links are written.
 const ids=Object.keys(resultFixtures);
 const uid='00000000-0000-4000-8000-000000000001';
 const mock=({ids,uid})=>{
  if(location.hostname!=='127.0.0.1')return;
  const inviteQA=new URLSearchParams(location.search).get('qa-invite');const auditQA=new URLSearchParams(location.search).has('qa-audit');const inviteToken='00000000-0000-4000-9100-000000000099';
  try{localStorage.removeItem('dgc-pending-v3');if(!new URLSearchParams(location.search).has('share'))sessionStorage.removeItem('dgc-qa');localStorage.setItem('dgc-shelf-v3',JSON.stringify(ids));if(inviteQA==='new'){localStorage.removeItem('dgc-shelf-v4:'+uid);sessionStorage.setItem('dgc-awaiting-invite',inviteToken);sessionStorage.setItem('dgc-accepting-invite',inviteToken)}else{sessionStorage.removeItem('dgc-awaiting-invite');sessionStorage.removeItem('dgc-accepting-invite')}}catch{}
  const encode=x=>btoa(JSON.stringify(x)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  const user={id:uid,aud:'authenticated',role:'authenticated',email:'qa@example.invalid',app_metadata:{provider:'google'},user_metadata:{name:'Mobile QA'},created_at:'2026-12-30T00:00:00Z'};
  const jwt=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.fake';
  if(new URLSearchParams(location.search).has('share'))localStorage.removeItem('dgc-auth-v2');else localStorage.setItem('dgc-auth-v2',JSON.stringify({access_token:jwt,refresh_token:'test-only',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user}));
  const initial=()=>({rows:[],profile:inviteQA==='new'?null:{user_id:uid,display_name:'Mobile QA',first_name:'',last_name:'',avatar:'',username_changed_at:new Date(Date.now()-18*86400000-60000).toISOString(),username_history:[],time_zone:null},links:[],requests:[{id:'own-mail',user_id:uid,name:'My QA message',kind:'help',status:'replied',details:'My original message',created_at:'2026-12-30T18:00:00Z',dgc_request_replies:[{id:'first-reply',body:'Initial reply from Ti',created_at:'2026-12-30T19:00:00Z'}]},{id:'other-mail',user_id:'00000000-0000-4000-8000-000000000002',name:'Other QA message',kind:'bug',status:'open',details:'Other player’s original message',created_at:'2026-12-30T17:00:00Z',dgc_request_replies:[]}],activity:[{id:'sent-qa',event_type:'request',other_name:'Puzzle Pal',is_requester:true,actor_is_you:true,event_at:'2026-12-30T17:00:00Z'}]});
  function get(){try{return JSON.parse(sessionStorage.getItem('dgc-qa'))||initial()}catch{return initial()}}
  function save(state){sessionStorage.setItem('dgc-qa',JSON.stringify(state))}
  const realFetch=window.fetch;
  window.fetch=async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input.url||String(input),location.href);
   if(!url.hostname.endsWith('.supabase.co'))return realFetch(input,init);
   const state=get(),method=init?.method||input.method||'GET';
   const body=init?.body?JSON.parse(init.body):null;
   const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
   const empty=()=>new Response(null,{status:204});
   if(url.pathname.endsWith('/dgc_shelves')){if(method==='GET')return json(inviteQA==='new'?(state.game_ids?{game_ids:state.game_ids}:null):{game_ids:ids});state.game_ids=body.game_ids;save(state);return empty()}
   if(url.pathname.endsWith('/dgc_profiles')){
    if(method==='GET')return json(state.profile);
    state.profile={...state.profile,...body};state.profileWrites=(state.profileWrites||0)+1;save(state);return json(state.profile);
   }
   if(url.pathname.endsWith('/dgc_results')){
    if(method==='GET')return json(state.rows);
    if(method==='POST'){const row=Array.isArray(body)?body[0]:body;state.rows=state.rows.filter(x=>x.game_id!==row.game_id||x.played_on!==row.played_on);state.rows.push({...row,id:crypto.randomUUID(),created_at:new Date().toISOString()});save(state);return empty();}
   }
   if(url.pathname.endsWith('/dgc_shares'))return json(state.links);
   if(url.pathname.endsWith('/dgc_is_admin'))return json(auditQA);
   if(url.pathname.endsWith('/dgc_requests')){
    if(method==='GET'){const filter=url.searchParams.get('user_id');return json(state.requests.filter(x=>(auditQA&&!filter)||x.user_id===uid).sort((a,b)=>b.created_at.localeCompare(a.created_at)))}
    if(method==='POST'){state.requests.unshift({...body,id:crypto.randomUUID(),status:'open',created_at:new Date().toISOString(),dgc_request_replies:[]});save(state);return empty()}
    if(method==='PATCH'&&auditQA){const id=url.searchParams.get('id')?.slice(3);state.requests=state.requests.map(x=>x.id===id?{...x,...body}:x);save(state);return empty()}
   }
   if(url.pathname.endsWith('/dgc_request_replies')&&method==='POST'&&auditQA){const req=state.requests.find(x=>x.id===body.request_id);req.dgc_request_replies.push({id:crypto.randomUUID(),body:body.body,created_at:new Date().toISOString()});save(state);return empty()}
   if(url.pathname.endsWith('/dgc_admin_inbox_senders')&&auditQA)return json(state.requests.filter(x=>body.p_requests.includes(x.id)).map(x=>({request_id:x.id,player_name:x.user_id===uid?'Mobile QA':'Other player'})));
   if(url.pathname.endsWith('/dgc_friend_activity'))return json(state.activity.slice(body.p_offset,body.p_offset+body.p_limit));
   if(url.pathname.endsWith('/dgc_admin_audit_report')){
    if(!auditQA)return json({message:'Administrator access required',code:'42501'},403);
    const rows=[
     {id:2,user_id:uid,event_type:'dgc_results insert',event_at:new Date().toISOString(),actor_name:'Mobile QA',username:'Mobile QA',email:'qa@example.invalid',game_id:'framed',puzzle_date:'2026-12-31',session_ip:'2001:db8:1234:5678:90ab:cdef:1234:5678',device:'iPhone',browser:'Safari',time_zone:'America/Denver'},
     {id:1,user_id:'00000000-0000-4000-8000-000000000002',event_type:'Game Club session observed',event_at:new Date(Date.now()-60000).toISOString(),username:'Other player',email:'other@example.invalid',session_ip:null}
    ];
    const scoped=rows.filter(e=>!body.p_actor||e.user_id===body.p_actor);
    const filtered=scoped.filter(e=>!body.p_category||(body.p_category==='Results'?e.event_type.includes('results'):body.p_category==='Session'?e.event_type.includes('session'):false));
    return json({events:filtered.slice(body.p_offset,body.p_offset+100),total:filtered.length,accounts:rows.map(e=>({user_id:e.user_id,name:e.username,email:e.email})),summary:{events:scoped.length,accounts:scoped.length,sessions:scoped.filter(e=>e.event_type.includes('session')).length,profiles:0,saves:scoped.filter(e=>e.game_id).length,shares:0,requests:0,bugs:0},activity:[],games:scoped.filter(e=>e.game_id).map(e=>({game_id:e.game_id,saves:1}))});
   }
   if(url.pathname.endsWith('/dgc_observe_session'))return json(null);
   if(url.pathname.endsWith('/dgc_create_share')){const token='qa-share-token';state.links.push({token,created_at:new Date().toISOString(),ids:body.p_ids});save(state);return json(token);}
   if(url.pathname.endsWith('/dgc_read_share'))return json(state.rows.filter(row=>state.links.some(link=>link.token===body.p_token&&link.ids.includes(row.id))).map(row=>({...row,display_name:state.profile.display_name})));
   if(url.pathname.endsWith('/dgc_daily_results_with_aliases'))return json(state.rows.filter(x=>x.visibility==='profile'));
   if(url.pathname.endsWith('/dgc_social_state')){const friends=state.friends||(inviteQA?[]:[{id:'friend-qa',name:'Puzzle Pal',status:'accepted'},{id:'decline-qa',name:'Decline QA',status:'incoming'},{id:'accept-qa',name:'Accept QA',status:'incoming'}]);return json({code:'00000000-0000-4000-9100-000000000001',short_code:'ABCDEF123456',friend_count:friends.filter(p=>p.status==='accepted').length,discoverable:false,friends,people:[],shared:state.direct||[],blocked:[]});}
   if(url.pathname.endsWith('/dgc_friend_action')){const friends=state.friends||(inviteQA?[]:[{id:'friend-qa',name:'Puzzle Pal',status:'accepted'},{id:'decline-qa',name:'Decline QA',status:'incoming'},{id:'accept-qa',name:'Accept QA',status:'incoming'}]);if(body.p_action==='accept'){state.activity.unshift({id:crypto.randomUUID(),event_type:'accepted',other_name:friends.find(p=>p.id===body.p_target)?.name,is_requester:false,actor_is_you:true,event_at:new Date().toISOString()})}state.friends=body.p_action==='accept'?friends.map(p=>p.id===body.p_target?{...p,status:'accepted'}:p):friends.filter(p=>p.id!==body.p_target);save(state);return json(null);}
   if(url.pathname.endsWith('/dgc_accept_invite')){if(!state.profile?.display_name)return json({message:'Set up your profile first'},400);state.inviteAccepts=(state.inviteAccepts||0)+1;state.friends=[{id:'inviter-qa',name:'Invite QA',status:'accepted'}];save(state);return json({id:'inviter-qa',name:'Invite QA',status:'accepted'})}
   if(url.pathname.endsWith('/dgc_player_profile')&&body.p_code===inviteToken)return json({id:'inviter-qa',name:'Invite QA',status:state.friends?.some(f=>f.id==='inviter-qa')?'accepted':'none',games:['wordle','zip','cruxle'],friend_count:0,mutuals:[],friends:null});
   if(url.pathname.endsWith('/dgc_player_profile'))return json({id:body.p_target||'friend-qa',name:body.p_target===uid?'Mobile QA':'Puzzle Pal',status:body.p_target===uid?'self':'accepted',games:['wordle','framed'],friend_count:2,mutuals:[{id:'other-qa',name:'Shared Pal'}],friends:[{id:uid,name:'Mobile QA'}]});
   if(url.pathname.endsWith('/dgc_share_with_friend')){state.direct=body.p_ids.map(id=>({recipient:body.p_recipient,name:'Puzzle Pal',result_id:id,game_id:'wordle',played_on:'2026-12-30'}));save(state);return json(body.p_ids.length);}
   if(url.pathname.endsWith('/dgc_social_results')) {
    const matches=state.rows.filter(r=>r.played_on===body.p_day);
    const own=matches.map(r=>({...r,display_name:'Mobile QA'}));
    const sample={id:'friend-wordle',user_id:'friend-qa',display_name:'Puzzle Pal',game_id:'wordle',played_on:body.p_day,result:'Wordle #2020\nSolved in 3/6 guesses\nPasted share text · Puzzle date not checked (not publisher verified)',visibility:'profile'};
    const remote=state.remoteRows??[sample];return json(body.p_friends_only?[...own,...remote]:[...own.filter(r=>r.visibility==='profile'),...remote]);
   }

   if(url.pathname.endsWith('/auth/v1/user'))return json(user);
   return json({message:'Unmocked QA request: '+url.pathname},400);
  };
 };
 if(seed)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed});
 seed=(await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+mock.toString()+')('+JSON.stringify({ids,uid})+')'})).identifier;
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Emulation.setTimezoneOverride',{timezoneId:'America/Denver'});
 const qaUrl=base+'?library-qa=1';await send('Page.navigate',{url:qaUrl});
 const waitFor=async(expression,label)=>{for(let i=0;i<120;i++){if(await evaluate('Boolean('+expression+')'))return;await pause(75)}throw Error('QA timed out: '+label)};
 const clickText=text=>evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.textContent.trim()==='+JSON.stringify(text)+'&&!x.disabled);if(!b)throw Error("missing "+'+JSON.stringify(text)+');b.click();return true})()');
 await waitFor('document.querySelectorAll(".game-grid > .game-card").length === '+ids.length+' && document.querySelector(".profile-button")','authenticated shelf');
 await evaluate('document.querySelector(".library-launch").click()');
 await waitFor('document.querySelectorAll(".library-tile").length==='+ids.length,ids.length+' catalog tiles');
 const libraryLinks=await evaluate('Array.from(document.querySelectorAll(".library-tile")).map(el=>({id:el.dataset.libraryGame,title:el.querySelector(".library-game-link")?.href,source:el.querySelector(".game-source")?.href}))');
 assert.equal(libraryLinks.length,ids.length);
 for(const link of libraryLinks){
  if(Object.hasOwn(pausedGames,link.id)){assert.equal(link.title,undefined);assert.equal(link.source,undefined);continue}
  assert.match(link.title,/^https:\/\//,link.id);assert.equal(link.source,link.title,link.id+' library title and source are identical');
 }
 assert.ok(await evaluate('!!document.querySelector("[data-library-game=worldle] .security-chip")'));
 assert.equal(await evaluate('document.querySelector("[data-library-game=worldle] .official-app-link").href'),'https://apps.apple.com/us/app/worldle-guess-the-country/id6505002321');

 await clickText('Done');
 for(const id of ids){
  await evaluate('document.querySelector('+JSON.stringify('[data-game="'+id+'"] .play')+').click()');
  await waitFor('document.querySelector(".game-workspace")','workspace '+id);
  const launch=await evaluate('(()=>{const el=document.querySelector(".game-launch-link")||document.querySelector(".play-pane iframe");return {link:el?.href||el?.src,source:document.querySelector(".game-workspace .game-source")?.href,target:el?.target,rel:el?.rel,sandbox:el?.getAttribute("sandbox")}})()');
  if(Object.hasOwn(pausedGames,id)){
   assert.equal(launch.link,undefined);assert.equal(launch.source,undefined);
   assert.ok(await evaluate('!!document.querySelector(".security-alert") && !document.querySelector(".official-link") && !document.querySelector("[data-game=worldle] a.game-source")'));
   assert.ok(await evaluate('!!document.querySelector(".security-report-row button")'));
   assert.ok(await evaluate('(()=>{const a=document.querySelector(".play-pane .official-app-link");return a?.href==="https://apps.apple.com/us/app/worldle-guess-the-country/id6505002321"&&a.target==="_blank"&&a.rel.includes("noopener")&&a.rel.includes("noreferrer")})()'));
  }else{
   assert.match(launch.link,/^https:\/\//,id);assert.equal(launch.source,launch.link,id+' workspace source goes directly to play');assert.equal(libraryLinks.find(link=>link.id===id)?.title,launch.link,id+' library and workspace play links match');
   if(launch.sandbox!==null&&launch.sandbox!==undefined){assert.ok(!/allow-popups|allow-top-navigation/.test(launch.sandbox));assert.ok(launch.sandbox.includes('allow-scripts'))}
   else{assert.equal(launch.target,'_blank');assert.ok(launch.rel.includes('noopener')&&launch.rel.includes('noreferrer'))}
  }
  await clickText('Record Score');
  await waitFor('!!document.querySelector(".record-pane:not([hidden]) textarea")','record '+id);
  const date=await evaluate('document.querySelector(".record-pane input[type=date]").value');
  const raw=resultFixtures[id](date);const parsed=validateResult(id,raw,date,{source:'paste'});
  assert.equal(parsed.ok,true,id);
  // First verify an unfinished submission cannot enable save.
  const paste=raw=>evaluate('(()=>{const t=document.querySelector(".record-pane textarea"),d=new DataTransfer();d.setData("text/plain",'+JSON.stringify(raw)+');t.dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,bubbles:true,cancelable:true}));return true})()');
  await paste('Blank board, not a final result');await waitFor('!!document.querySelector(".validation-status.failed")','reject '+id);
  assert.ok(await evaluate('[...document.querySelectorAll(".record-pane button")].find(b=>b.textContent==="Save Result").disabled'),id);
  await paste(raw);await waitFor('!!document.querySelector(".validation-status.matched")','recognize '+id);
  const dims=await evaluate('(()=>{const el=document.querySelector(".game-workspace"),r=el.getBoundingClientRect();return {width:innerWidth,left:r.left,right:r.right,scroll:el.scrollWidth,client:el.clientWidth}})()');
  assert.ok(dims.left>=-2&&dims.right<=dims.width+2&&dims.scroll<=dims.client+2,'mobile dialog overflow '+id);
  await clickText('Save Result');
  await waitFor('!document.querySelector(".game-workspace") && document.querySelector('+JSON.stringify('[data-game="'+id+'"].completed')+')','saved '+id);
  const stored=await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).rows.find(r=>r.game_id==='+JSON.stringify(id)+')');
  assert.equal(stored.result,parsed.result.text,id);assert.equal(stored.visibility,'private',id);assert.equal(stored.played_on,date,id);
  console.log('PASS MOBILE',id,Object.hasOwn(pausedGames,id)?'web security hold, recording retained':'isolated launch '+launch.link,'paste / reject / save',date);
 }

 // Actual local OCR, not a mocked parser response. Redactle has no date anchor.
 await evaluate('document.querySelector("[data-game=redactle] .play").click()');
 await waitFor('!!document.querySelector(".game-workspace")','screenshot workspace');
 await evaluate(`(async()=>{const c=document.createElement('canvas');c.width=1250;c.height=440;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='48px Arial';['Redactle #1729','I solved Redactle in 36 guesses','accuracy: 75.0%','time: 00:08:30'].forEach((line,i)=>x.fillText(line,40,80+i*95));const blob=await new Promise(r=>c.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([blob],'qa-result.png',{type:'image/png'}));const input=document.querySelector('.record-pane input[type=file]');input.files=d.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 let recognized=false;
 for(let i=0;i<220;i++){if(await evaluate('!!document.querySelector(".validation-status.matched")')){recognized=true;break}if(await evaluate('!!document.querySelector(".validation-status.failed")'))break;await pause(250)}
 assert.ok(recognized,'local OCR failed: '+await evaluate('document.querySelector(".record-pane")?.innerText'));
 await clickText('Save Result');await waitFor('!document.querySelector(".game-workspace")','OCR saved');
 assert.match(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).rows.find(r=>r.game_id==="redactle").result'),/Screenshot supplied/);
 console.log('PASS MOBILE actual on-device OCR screenshot upload and saved evidence label');
 await clickText('My Results');
 await waitFor('document.querySelectorAll(".result-card").length>0','saved history');
 const count=await evaluate('document.querySelectorAll(".result-card").length');
 await evaluate('document.querySelector(".share-controls input").click()');
 await evaluate('(()=>{const s=document.querySelector(".direct-share-controls select");s.value="friend-qa";s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await clickText('Share with Friend');
 await waitFor('JSON.parse(sessionStorage.getItem("dgc-qa")).direct?.length>0','direct share');
 await evaluate('document.querySelector(".share-controls input").click()');
 await clickText('Create Public Link');
 await waitFor('!!document.querySelector("input[aria-label=\\\"Public share link\\\"]")','share link');
 const shared=await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).links[0]');
 assert.equal(shared.ids.length,count);
 assert.equal(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).rows.length'),ids.length);
 assert.ok(await evaluate('!Array.from(document.querySelectorAll("a[href]")).some(a=>a.hostname==="worldle.teuteuf.fr")'));
 await clickText('Edit Profile');
 await waitFor('!!document.querySelector("select[aria-label=\\\"Time zone\\\"]")','device timezone choice');
 assert.equal(await evaluate('document.querySelector("select[aria-label=\\\"Time zone\\\"]").value'),'');
 await evaluate('(()=>{const s=document.querySelector("select[aria-label=\\\"Time zone\\\"]");s.value="Asia/Tokyo";s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 assert.equal(await evaluate('document.querySelector(".username-cooldown summary small").textContent'),'12 days left');
 assert.ok(await evaluate('!document.querySelector(".username-cooldown").open && document.querySelector(".modal input[required]").disabled'));
 await evaluate('document.querySelector(".username-cooldown summary").click()');
 await waitFor('document.querySelector(".username-cooldown").open && document.querySelectorAll(".cooldown-details time").length===2','username date details');
 console.log('PASS username cooldown: optional dates, 12-day countdown, server-controlled timestamp, locked input');
 await clickText('Save Profile');
 await waitFor('!document.querySelector(".modal")','profile save');
 assert.equal(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).profile.time_zone'),'Asia/Tokyo');
 await clickText('Club Results');
 await waitFor('document.querySelector(".social-score-card")','club score ticket');
 assert.equal(await evaluate('document.querySelector(".social-score-card .score-stamp strong").textContent'),'3/6');
 assert.ok(await evaluate('!document.querySelector(".social-score-card .score-evidence").open'));
 await clickText('Compare with friends');
 await waitFor('document.querySelector(".comparison-card")','friends comparison');
 const compareMetric=await evaluate('(()=>{const p=document.querySelector(".comparison-pair"),r=p.getBoundingClientRect();return {width:innerWidth,left:r.left,right:r.right,cols:getComputedStyle(p).gridTemplateColumns.split(/\\s+/).length,scroll:document.documentElement.scrollWidth}})()');
 assert.equal(compareMetric.cols,2);assert.ok(compareMetric.right<=compareMetric.width+2&&compareMetric.scroll<=compareMetric.width+2);
 await evaluate('document.querySelector(".social-nav button:last-child").click()');
 await waitFor('!!document.querySelector(".friend-requests")','incoming requests');
 await clickText('Decline');await waitFor('!document.querySelector(".friend-requests").innerText.includes("Decline QA")','decline request');
 await clickText('Accept');await waitFor('document.querySelector(".friends-overview .friend-count-number").textContent==="2"','accept count');
 await clickText('+ Add Friends');await waitFor('!!document.querySelector(".invite-qr")','local QR');
 assert.match(await evaluate('document.querySelector(".invite-text-code strong").textContent'),/ABCD.*EF12.*3456/);
 const qrPng=pngjs.PNG.sync.read(Buffer.from((await evaluate('document.querySelector(".invite-qr").src')).split(',')[1],'base64'));
 const qrDecoded=jsQR(new Uint8ClampedArray(qrPng.data),qrPng.width,qrPng.height);
 assert.equal(qrDecoded?.data,await evaluate('document.querySelector(\"input[aria-label=\\\"Your friend invite link\\\"]\").value'));
 console.log('PASS rendered invitation QR image independently decodes to the exact invite URL');

 await clickText('My Profile');await waitFor('!!document.querySelector(".player-preview .player-counts")','player profile');
 assert.match(await evaluate('document.querySelector(".player-preview").innerText'),/On the daily shelf/);
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+2'));
 assert.ok(await evaluate('Array.from(document.querySelectorAll(".game-pills span")).every(x=>["Wordle","Framed"].includes(x.textContent.trim()))'));
 console.log('PASS friend requests: decline, accept, updated count, QR, short code, direct share and profile');
 await evaluate('(()=>{const s=JSON.parse(sessionStorage.getItem("dgc-qa"));s.friends.push({id:"third-qa",name:"Third QA",status:"accepted"},{id:"fourth-qa",name:"Fourth QA",status:"accepted"});sessionStorage.setItem("dgc-qa",JSON.stringify(s));return true})()');
 await waitFor('document.querySelector(".friends-overview .friend-count-number")?.textContent==="4" && document.querySelector(".profile-count")?.textContent.includes("4 friends")','remote friend acceptance without refresh');
 await clickText('Compare with friends');
 await waitFor('document.querySelectorAll(".compare-choice input").length===4','four friend options');
 await evaluate('(()=>{const x=[...document.querySelectorAll(".compare-choice input")].filter(x=>!x.checked);x[0].click();x[1].click();return true})()');
 await waitFor('document.querySelectorAll(".compare-choice input:checked").length===3 && document.querySelectorAll(".comparison-pair .comparison-cell").length>=4','three comparison friends');
 assert.equal(await evaluate('document.querySelectorAll(".compare-choice input:disabled").length'),1);
 assert.equal(await evaluate('document.querySelector(".comparison-pair").children.length'),4);
 assert.ok(await evaluate('document.querySelector(".comparison-game-heading a.comparison-play").href.startsWith("https://") && document.documentElement.scrollWidth<=innerWidth+2'));
 console.log('PASS multi-friend comparison: three-person selection limit, four cells, game link and mobile width');
 // The remote API fixture is changed without navigation, focus, visibility events, or clicks.
 // The active comparison must receive a new score and its revocation on the timer.
 await evaluate(`(()=>{const s=JSON.parse(sessionStorage.getItem("dgc-qa"));s.remoteRows=[{id:"live-remote-score",user_id:"friend-qa",display_name:"Puzzle Pal",game_id:"wordle",played_on:document.querySelector('input[aria-label="Club result date"]').value,result:"Wordle #2020\\nSolved in 2/6 guesses\\nPasted share text",visibility:"friends"}];sessionStorage.setItem("dgc-qa",JSON.stringify(s));return true})()`);
 await waitFor('Array.from(document.querySelectorAll(".comparison-cell")).some(x=>x.querySelector(".compare-name")?.textContent==="Puzzle Pal"&&x.querySelector(".score-stamp strong")?.textContent==="2/6")','friend score arrives automatically');
 await evaluate('(()=>{const s=JSON.parse(sessionStorage.getItem("dgc-qa"));s.remoteRows=[];sessionStorage.setItem("dgc-qa",JSON.stringify(s));return true})()');
 await waitFor('!Array.from(document.querySelectorAll(".comparison-cell")).some(x=>x.querySelector(".compare-name")?.textContent==="Puzzle Pal"&&x.querySelector(".score-stamp strong")?.textContent==="2/6")','revoked score disappears automatically');
 console.log('PASS foreground polling: remote friendship updates both count locations; remote score appears and disappears without refresh');


 // Personal inbox: actual submission, timeline, and foreground reply refresh.
 await clickText('My Inbox');
 await waitFor('document.querySelector(".inbox-thread")?.innerText.includes("Initial reply from Ti")','personal inbox thread and reply');
 assert.equal(await evaluate('document.querySelectorAll(".inbox-thread").length'),1);
 assert.equal(await evaluate('document.querySelectorAll(".inbox-thread time[datetime]").length'),2);
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+2'));
 await clickText('Help Request');
 await waitFor('document.querySelector(".modal textarea")','new inbox request');
 await evaluate(`(()=>{const m=document.querySelector('.modal');for(const [el,value] of [[m.querySelector('input[required]'),'Inbox QA submission'],[m.querySelector('textarea'),'Request from mobile QA']]){Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}))}return true})()`);
 await clickText('Submit Request');
 await waitFor('!document.querySelector(".modal")&&document.querySelector(".inbox-thread")?.innerText.includes("Inbox QA submission")','submitted message automatically appears');
 await evaluate(`(()=>{const s=JSON.parse(sessionStorage.getItem('dgc-qa'));s.requests.find(x=>x.id==='own-mail').dgc_request_replies.push({id:'live-reply',body:'Live reply QA',created_at:new Date().toISOString()});sessionStorage.setItem('dgc-qa',JSON.stringify(s));return true})()`);
 await waitFor('document.querySelector(".inbox-threads")?.innerText.includes("Live reply QA")','new developer reply without refresh');
 await clickText('Friend Activity');
 await waitFor('document.querySelectorAll(".activity-event").length===2','request and acceptance history');
 assert.ok(await evaluate('document.querySelector(".friend-timeline").innerText.includes("You accepted Accept QA")&&document.querySelector(".friend-timeline").innerText.includes("You sent a friend request to Puzzle Pal")'));
 assert.equal(await evaluate('document.querySelectorAll(".activity-event time[datetime]").length'),2);
 await clickText('Manage Friends');
 await waitFor('!!document.querySelector(".friends-overview")','manage friends from inbox');
 await clickText('Friend Activity');
 await waitFor('document.querySelectorAll(".activity-event").length===2','friend activity shortcut');
 await clickText('My Inbox');
 await waitFor('document.querySelector(".inbox-thread")?.innerText.includes("Inbox QA submission")','main inbox opens messages');
 console.log('PASS mobile personal inbox: submitted message, timestamped replies, live reply, friend timeline and navigation');
 console.log('PASS mobile scores: visually structured result, evidence disclosure, two-column friend comparison, personal invite');
 const sharePage=base+'?share=qa-share-token';await send('Page.navigate',{url:sharePage});
 await waitFor('document.querySelectorAll(".share-view .result-card").length==='+count,'public shared result viewer');
 console.log('PASS authenticated mobile QA: '+ids.length+' private results, selected share link and public viewer, synced timezone override (mock API, no production data).');
 const inviteToken='00000000-0000-4000-9100-000000000099';
 await send('Page.navigate',{url:base+'?qa-invite=existing&friend='+inviteToken});
 await waitFor('Array.from(document.querySelectorAll("button")).some(b=>b.textContent.trim()==="Accept Invite")','signed-in personal invite');
 await clickText('Accept Invite');
 await waitFor('document.body.innerText.includes("You and Invite QA are now friends!") && document.querySelector(".friends-overview .friend-count-number")?.textContent==="1"','single-tap direct accept');
 assert.equal(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).inviteAccepts'),1);
 await send('Page.navigate',{url:base+'?qa-invite=new'});
 await waitFor('!!document.querySelector(".setup-profile")','new account onboarding after consent');
 await evaluate(`(()=>{const x=document.querySelector('.setup-profile input[required]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(x,'Fresh QA');x.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.setup-profile input[type=checkbox]').click();return true})()`);
 await clickText('Save & Accept Invite');
 await waitFor('!document.querySelector(".modal") && document.body.innerText.includes("You and Invite QA are now friends!") && document.querySelector(".friends-overview .friend-count-number")?.textContent==="1"','one profile save and automatic invitation acceptance');
 assert.equal(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).profileWrites'),1);
 assert.equal(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).inviteAccepts'),1);
 await clickText('Daily Shelf');
 await waitFor('document.body.innerText.includes("0 saved games") && document.querySelectorAll(".game-grid > .game-card").length===0','new account empty shelf');
 assert.deepEqual(await evaluate('JSON.parse(sessionStorage.getItem("dgc-qa")).game_ids'),[]);
 await evaluate('(()=>{const s=JSON.parse(sessionStorage.getItem("dgc-qa"));s.friends.push({id:"remote-qa",name:"Remote QA",status:"accepted"});sessionStorage.setItem("dgc-qa",JSON.stringify(s));return true})()');
 await waitFor('document.querySelector(".profile-count")?.textContent.includes("2 friends")','header live update outside club');
 console.log('PASS background account changes update the header while Daily Shelf stays open');
 await clickText('My Results');
 await waitFor('!!document.querySelector(\"input[aria-label=\\\"Result date\\\"]\")','personal result history');
 await evaluate(`(()=>{const s=JSON.parse(sessionStorage.getItem("dgc-qa"));s.rows.push({id:"own-remote-score",user_id:"00000000-0000-4000-8000-000000000001",game_id:"wordle",played_on:document.querySelector('input[aria-label="Result date"]').value,result:"Wordle #2020\\nSolved in 1/6 guesses\\nPasted share text",visibility:"private",created_at:new Date().toISOString()});sessionStorage.setItem("dgc-qa",JSON.stringify(s));return true})()`);
 await waitFor('Array.from(document.querySelectorAll(".result-card .score-stamp strong")).some(x=>x.textContent==="1/6")','personal score from remote session without refresh');
 console.log('PASS personal score history updates when a different device saves a result');


 console.log('PASS QR/link consent: signed-in direct accept, new profile saved only once, automatic post-sign-in acceptance, zero default favorites');
 
 // Admin-only readable audit cards, exact filters and mobile overflow checks.
 await send('Page.navigate',{url:base+'?qa-audit=1'});
 await waitFor('Array.from(document.querySelectorAll("button")).some(b=>b.textContent.trim()==="Developer Console")','admin console');
 await clickText('My Inbox');
 await waitFor('document.querySelectorAll(".inbox-thread").length===1','admin personal inbox');
 assert.ok(await evaluate('document.querySelector(".inbox-thread").innerText.includes("My QA message")'));
 await clickText('Developer Console');
 await waitFor('document.querySelectorAll(".inbox-thread").length===2&&document.querySelector(".inbox-threads").innerText.includes("Other player")','developer sees support queue and sender name');
 await evaluate(`(()=>{const x=document.querySelector('textarea[aria-label="Reply to Other QA message"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(x,'Developer QA response');x.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 await evaluate(`[...document.querySelectorAll('.inbox-thread')].find(x=>x.innerText.includes('Other QA message')).querySelector('button.primary').click()`);
 await waitFor('document.querySelector(".inbox-threads").innerText.includes("Developer QA response")','developer response stored');
 await clickText('My Inbox');
 await waitFor('document.querySelectorAll(".inbox-thread").length===1','admin personal inbox after reply');
 assert.ok(await evaluate('!document.querySelector(".inbox-threads").innerText.includes("Developer QA response")'));
 await clickText('Developer Console');
 console.log('PASS separate admin personal and moderation inboxes; response stored in correct thread');
 await clickText('Security & Audit');
 await waitFor('document.querySelectorAll(".audit-card").length===2','audit cards');
 assert.ok(await evaluate('document.querySelector(".audit-card").innerText.includes("Saved a game result") && document.querySelector(".audit-card").innerText.includes("Mobile QA") && document.querySelector(".audit-card").innerText.includes("Framed") && document.querySelector(".audit-card").innerText.includes("Safari") && document.querySelector(".audit-card").innerText.includes("2001:db8")'));
 assert.ok(await evaluate('document.querySelectorAll(".audit-card")[1].innerText.includes("Not available") && document.querySelectorAll(".audit-card")[1].innerText.includes("Not collected")'));
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+2 && Array.from(document.querySelectorAll(".audit-card")).every(c=>c.scrollWidth<=c.clientWidth+2)'),'audit mobile overflow');
 await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Search audit log"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Other player');input.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 await waitFor('document.querySelectorAll(".audit-card").length===1 && document.querySelector(".audit-card").innerText.includes("Other player")','audit search');
 await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Search audit log"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true}));const select=document.querySelector('select[aria-label="Filter audit activity"]');select.value='Results';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await waitFor('document.querySelectorAll(".audit-card").length===1 && document.querySelector(".audit-card").innerText.includes("Saved a game result")','audit action filter');
 await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Filter audit activity"]');select.value='All activity';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await waitFor('document.querySelectorAll(".audit-card").length===2','audit reset category');
 await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Filter audit by user"]');select.value='00000000-0000-4000-8000-000000000002';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await waitFor('document.querySelectorAll(".audit-card").length===1 && document.querySelector(".audit-card").innerText.includes("Other player")','audit user filter');
 // Load the real reader in a worker and verify a public DNS IP and reserved IP.
 assert.ok(await evaluate(`new Promise((resolve,reject)=>{const w=new Worker('/daily-game-club/geo/geo-worker.js');const timer=setTimeout(()=>{w.terminate();reject(Error('geo worker timed out'))},30000);w.onmessage=({data})=>{clearTimeout(timer);w.terminate();resolve(Boolean(data.results?.['8.8.8.8']?.country)&&data.results?.['2001:db8::1']===null)};w.onerror=()=>{clearTimeout(timer);w.terminate();reject(Error('geo worker failed'))};w.postMessage({id:1,ips:['8.8.8.8','2001:db8::1']})})`));
 console.log('PASS 390px admin audit: exact account/action filter, real offline public-IP lookup, reserved IP, readable mobile layout');
 
 // The opt-in publisher audit now uses manual HTTP redirects and does not execute untrusted JavaScript.
 if(process.env.DGC_LIVE_AUDIT==='1'){
  const {auditAll}=await import('./audit-game-destinations.mjs');
  for(const item of await auditAll())console.log('PUBLISHER',item.game,item.status,item.detail);
 }



}finally{
 try{ws?.close()}catch{};proc?.kill();await new Promise(r=>server.close(r));await pause(250);await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
