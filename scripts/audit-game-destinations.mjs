// Read-only HTTP/TLS reachability audit. It never executes publisher scripts,
// sends player information, or follows an unexpected origin.
import {approvedGameDestinations,pausedGames} from '../src/game-security.js';
import {appendFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const redirects=new Set([301,302,303,307,308]);
export async function auditDestination(id,start,{request=fetch}={}){
 const expected=new URL(start),chain=[];
 let current=expected;
 const finish=(status,detail)=>({game:id,origin:expected.origin,paused:Object.hasOwn(pausedGames,id),status,detail,chain});
 if(expected.protocol!=='https:'||expected.username||expected.password||expected.port)return finish('review','Invalid approved starting URL');
 for(let hops=0;hops<=5;hops++){
  let response;
  try{
   response=await request(current.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'DailyGameClub-link-audit/1.0','Accept':'text/html,application/xhtml+xml'}});
   chain.push({host:current.hostname,status:response.status});
   const location=response.headers.get('location');
   // Do not consume or execute the remote document.
   await response.body?.cancel().catch(()=>{});
   if(redirects.has(response.status)){
    if(!location)return finish('unverified','Redirect missing Location header');
    let next;
    try{next=new URL(location,current)}catch{return finish('review','Invalid redirect URL')}
    if(next.protocol!=='https:'||next.username||next.password||next.origin!==expected.origin){
     return finish('review','Unexpected redirect origin: '+next.origin);
    }
    // A same-origin path change is visible in the result but not proof of compromise.
    if(hops===5)return finish('unverified','Redirect limit reached');
    current=next;continue;
   }
   if(response.ok){
    if(current.pathname!==expected.pathname||current.search!==expected.search)return finish('review','Publisher changed the final path; inspect before approving');
    return finish('reachable','HTTPS entry responded; ads and browser redirects not verified');
   }
   return finish('unverified','HTTP '+response.status+'; access may require browser, login, or bot verification');
  }catch(e){
   return finish('unverified','Request failed or timed out ('+(e?.name||'Error')+')');
  }
 }
 return finish('unverified','Redirect limit reached');
}
export async function auditAll(){
 const results=[],entries=Object.entries(approvedGameDestinations);
 for(let i=0;i<entries.length;i+=4){
  const group=entries.slice(i,i+4);
  results.push(...await Promise.all(group.map(async([id,url])=>{
   // Never intentionally request a paused game until a human confirms it is ready for review.
   if(Object.hasOwn(pausedGames,id))return {game:id,origin:new URL(url).origin,paused:true,status:'hold',detail:'Player-reported suspicious redirect; not probed',chain:[]};
   return auditDestination(id,url);
  })));
 }
 return results;
}
function summary(results){
 const safe=value=>String(value).replace(/[|\r\n]/g,' ');
 return ['# Game Club publisher-link audit','','HTTP/TLS entry only. No JavaScript, advertising, reputation or device-specific redirect certification. A reachable URL is not a safety guarantee.','','| Game | Status | Detail |','|---|---|---|',...results.map(r=>'| '+[r.game,r.status,r.detail].map(safe).join(' | ')+' |'),''].join('\n');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const results=await auditAll();
 const report=summary(results);
 console.log(report);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
 if(process.env.DGC_AUDIT_OUTPUT)writeFileSync(process.env.DGC_AUDIT_OUTPUT,JSON.stringify({checked_at:new Date().toISOString(),results},null,2));
 if(results.some(x=>x.status==='review'))process.exitCode=1;
}
