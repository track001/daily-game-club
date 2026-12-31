// Isolated publisher probe, NOT a production browser protection mechanism.
// No player session, credentials, puzzle answers, ad clicks or persistent state.
import {approvedGameDestinations,pausedGames} from '../src/game-security.js';
import {appendFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const reportedDomain='front-flint.com';
const isReported=url=>url.hostname===reportedDomain||url.hostname.endsWith('.'+reportedDomain);
const redirectCodes=new Set([301,302,303,307,308]);
export function classifyNavigation(raw,allowedOrigin,{top=true,popup=false}={}){
 let url;try{url=new URL(raw)}catch{return 'invalid-navigation'}
 if(isReported(url))return 'reported-domain';
 if(popup)return 'popup';
 if(url.protocol!=='https:'||url.username||url.password||url.port)return 'unsafe-navigation';
 if(top&&url.origin!==allowedOrigin)return 'off-origin-navigation';
 return null;
}
const host=raw=>{try{return new URL(raw).hostname||'(non-web URL)'}catch{return '(invalid URL)'}};
const alarming=text=>/\b(?:virus threat|your (?:iphone|device) (?:is|might|may) (?:be )?(?:infected|under virus threat)|run (?:a |an )?(?:quick|antivirus) scan|install (?:a |an )?(?:configuration )?profile)\b/i.test(text);
export async function probe(browser,device,id,start,{dwellMs=12000}={}){
 const origin=new URL(start).origin,events=[];
 let frameRedirects=0,loaded=false,complete=false,detail='',http=null;
 const add=(type,destination)=>{if(events.length<25&&!events.some(x=>x.type===type&&x.host===destination))events.push({type,host:destination})};
 const context=await browser.newContext({...device,locale:'en-US',acceptDownloads:false,serviceWorkers:'block'});
 try{
  const page=await context.newPage();
  context.on('page',popup=>{add('popup-attempt','(new window)');void popup.close().catch(()=>{})});
  page.on('download',download=>{add('download-attempt','(download)');void download.cancel().catch(()=>{})});
  page.on('dialog',dialog=>{add(alarming(dialog.message())?'scare-dialog':'unexpected-dialog','(dialog)');void dialog.dismiss().catch(()=>{})});
  page.on('framenavigated',frame=>{if(frame===page.mainFrame()&&frame.url()!=='about:blank'&&classifyNavigation(frame.url(),origin)){add('unexpected-committed-navigation',host(frame.url()));void page.close().catch(()=>{})}});
  await context.route('**/*',async route=>{
   const req=route.request(),raw=req.url();
   let url;try{url=new URL(raw)}catch{await route.abort();return}
   if(isReported(url)){add('reported-domain-request',url.hostname);await route.abort();return}
   if(!req.isNavigationRequest()){await route.continue();return}
   // A frame may not exist yet for a newly opened window. Fail closed.
   let top=true,popup=true;
   try{const frame=req.frame();top=!frame.parentFrame();popup=frame.page()!==page}catch{}
   const reason=classifyNavigation(raw,origin,{top,popup});
   if(reason){add(reason,url.hostname);await route.abort();return}
   try{
    // Do not let the automation client follow any HTTP redirect. Same-origin
    // redirects are also stopped and marked unverified; a follow-on route may
    // not be intercepted. Third-party frame redirects are suppressed.
    const response=await route.fetch({maxRedirects:0,timeout:12000});
    try{
     if(redirectCodes.has(response.status())){
      const loc=response.headers().location;
      let next='';try{if(loc)next=new URL(loc,raw).href}catch{}
      const why=classifyNavigation(next,origin,{top,popup});
      if(why==='reported-domain'||top&&why)add(why,host(next));
      else if(top){detail='Same-origin HTTP redirect stopped; inspect destination manually'}
      else frameRedirects++;
      await route.abort();return;
     }
     if(top)http=response.status();
     await route.fulfill({response});
    }finally{await response.dispose()}
   }catch{if(top&&!detail)detail='Navigation fetch interrupted or timed out';await route.abort().catch(()=>{})}
  });
  try{
   const response=await page.goto(start,{waitUntil:'domcontentloaded',timeout:20000});
   loaded=!!response?.ok();http=response?.status()??http;
   if(!loaded&&!detail)detail='HTTP '+(http??'unknown')+'; unable to verify page';
  }catch{if(!detail)detail='Publisher navigation interrupted or unavailable'}
  if(loaded){
   // No clicks: an ad activated only by later gameplay is outside this sample.
   for(let spent=0;spent<dwellMs;spent+=3000){
    if(page.isClosed())break;
    await new Promise(resolve=>setTimeout(resolve,Math.min(3000,dwellMs-spent)));
    try{
     const body=await page.locator('body').innerText({timeout:1500});
     if(alarming(body))add('possible-scare-text',host(page.url()));
     if(/verify (?:that )?you are (?:a )?human|checking your browser|access denied|captcha required/i.test(body.slice(0,2000))){detail='Access challenge detected; no bypass attempted';break}
     if(spent+3000>=dwellMs)complete=true;
    }catch{if(!detail)detail='Page became unavailable during observation'}
   }
  }
 }catch{if(!detail)detail='Unable to create or observe page'}
 finally{await context.close().catch(()=>{})}
 const status=events.length?'review':loaded&&complete&&!detail?'sample-clear':'unverified';
 return {game:id,status,http,events,frame_redirects_suppressed:frameRedirects,detail:events.length?'Observed attempt(s); inspect before judging malicious':detail||'No flagged events during guarded passive sample'};
}
const safe=v=>String(v).replace(/[|\r\n]/g,' ');
export async function auditAll(){
 const {webkit,devices}=await import('playwright');
 const device=devices['iPhone 13'];if(!device)throw Error('Mobile device profile missing');
 const browser=await webkit.launch({headless:true}),results=[],entries=Object.entries(approvedGameDestinations);
 try{
  for(let i=0;i<entries.length;i+=4){
   const batch=await Promise.all(entries.slice(i,i+4).map(async([id,url])=>{
    if(Object.hasOwn(pausedGames,id))return {game:id,status:'hold',events:[],detail:'Browser hold; intentionally not contacted'};
    try{return await probe(browser,device,id,url)}catch{return {game:id,status:'unverified',events:[],detail:'Browser context failed'}}
   }));results.push(...batch);for(const r of batch)console.log(JSON.stringify(r));
  }
 }finally{await browser.close()}
 return results;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const results=await auditAll();
 const summary=['# Guarded mobile WebKit publisher audit','','Linux WebKit with iPhone 13 device parameters; NOT physical Safari. One passive 12-second sample per active publisher URL; no accounts, clicks, completion, or ad interactions. HTTP navigation redirects and known reported domain are guarded; third-party frame redirects are suppressed. Unknown ads, later actions, targeting and real-device differences remain unverified. Review does not necessarily mean malicious. A clear sample is not a safety certificate.','','| Game | Status | Observations |','|---|---|---|',...results.map(r=>'| '+[r.game,r.status,r.detail+(r.events.length?' ('+r.events.map(e=>e.type+': '+e.host).join('; ')+')':'')].map(safe).join(' | ')+' |'),''].join('\n');
 console.log(summary);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
 if(process.env.DGC_AUDIT_OUTPUT)writeFileSync(process.env.DGC_AUDIT_OUTPUT,JSON.stringify({checked_at:new Date().toISOString(),engine:'Playwright WebKit (Linux), iPhone 13 profile',dwell_ms:12000,results},null,2));
 if(results.some(r=>r.status==='review'||r.status==='unverified'))process.exitCode=1;
}
