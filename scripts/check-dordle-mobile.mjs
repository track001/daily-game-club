// Guest-only, mobile WebKit functional probe. No real player account or scores saved.
import {webkit,devices} from 'playwright';
import {validateResult} from '../src/result-format.js';
import {approvedGameDestinations} from '../src/game-security.js';
import assert from 'node:assert/strict';
const browser=await webkit.launch({headless:true});
const origin='https://dordle.io',gameOrigin='https://play.1gdata.com';
const captured=[];
const context=await browser.newContext({...devices['iPhone 13'],locale:'en-US',timezoneId:'America/Denver',acceptDownloads:false,serviceWorkers:'block'});
try{
 const page=await context.newPage();
 // Only known publisher/game hosts and same-origin resources; advertisements are
 // excluded from this functional check. Separate security audit observes ads.
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.protocol!=='https:'||/(^|\.)(?:doubleclick\.net|googleadservices\.com|googlesyndication\.com|front-flint\.com)$/.test(u.hostname))return route.abort();
  if(req.isNavigationRequest()){
   if(![origin,gameOrigin].includes(u.origin))return route.abort();
   try{
    const res=await route.fetch({maxRedirects:0,timeout:15000});
    try{if(res.status()>=300&&res.status()<400){console.log('Navigation redirect guarded:',u.origin,res.status());return route.abort()}console.log('Navigation HTTP:',u.origin,res.status());await route.fulfill({response:res})}
    finally{await res.dispose()}
   }catch{await route.abort().catch(()=>{})}
  }else await route.continue();
 });
 context.on('page',p=>void p.close().catch(()=>{}));
 await context.exposeBinding('dgcTestShareSample',({frame},value)=>{
  if(frame.url().startsWith(gameOrigin+'/')&&typeof value==='string'&&value.length<=4000)captured.push(value);
 });
 // Observe the exact application-generated payload, then forward to the real
 // native APIs unchanged. This tests export formatting, not iOS paste permission.
 await context.addInitScript(()=>{
  if(location.origin!=='https://play.1gdata.com')return;
  const report=s=>{if(typeof s==='string')void window.dgcTestShareSample(s)};
  try{const clip=Object.getPrototypeOf(navigator.clipboard),original=clip.writeText;if(original)clip.writeText=function(s){report(s);return original.call(this,s)};const write=clip.write;if(write)clip.write=function(items){for(const item of items)if(item.types.includes('text/plain'))void item.getType('text/plain').then(b=>b.text()).then(report).catch(()=>{});return write.call(this,items)}}catch{}
  try{const proto=Object.getPrototypeOf(navigator),original=proto.share;if(original)proto.share=function(data){report(data?.text);return original.call(this,data)}}catch{}
  const copy=Document.prototype.execCommand;
  Document.prototype.execCommand=function(name,...args){
    if(name==='copy'){
      const el=document.activeElement;
      report(el&&typeof el.value==='string'&&el.selectionStart!=null?el.value.slice(el.selectionStart,el.selectionEnd):document.getSelection()?.toString());
    }
    return copy.call(this,name,...args);
  };
  document.addEventListener('copy',event=>{queueMicrotask(()=>{try{report(event.clipboardData?.getData('text/plain'))}catch{}})});
 });
 const response=await page.goto(approvedGameDestinations.dordle,{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(response?.ok(),'Dordle entry unavailable');
 const deadline=Date.now()+25000;
 let frame;
 while(Date.now()<deadline){
  frame=page.frames().find(f=>f.url().startsWith(gameOrigin+'/'));
  if(frame&&await frame.getByRole('button',{name:'Enter',exact:true}).count())break;
  await new Promise(r=>setTimeout(r,300));
 }
 console.log('Observed frame origins:',JSON.stringify(page.frames().map(f=>{try{return new URL(f.url()).origin}catch{return 'unavailable'}})));
 let wrapperLoaded=!!frame&&await frame.getByRole('button',{name:'Enter',exact:true}).count()>0;
 if(!wrapperLoaded){
  // This game frame URL was observed in a normal Chrome visit; direct test
  // only diagnoses the export logic, not the full Dordle.io wrapper.
  console.log('Wrapper game unavailable; separately testing observed game frame URL.');
  const direct=await page.goto('https://play.1gdata.com/qy44bhca/index.html',{waitUntil:'domcontentloaded',timeout:20000});
  assert.ok(direct?.ok(),'Direct game frame not available');
  frame=page.mainFrame();
 }
 await frame.getByRole('button',{name:'Enter',exact:true}).waitFor({timeout:20000});
 const close=frame.getByRole('button',{name:'Close',exact:true});
 if(await close.count())await close.first().click({timeout:3000}).catch(()=>{});
 const start=await frame.locator('body').innerText();
 const number=start.match(/\bDaily\s+#(\d+)\b/i)?.[1];
 assert.ok(number,'Daily puzzle number not visible');
 let guesses=0;
 for(const word of ['crane','shout','spear','plumb','flick','wedge','jazzy']){
  for(const key of word.toUpperCase())await frame.getByRole('button',{name:key,exact:true}).click({timeout:3500});
  await frame.getByRole('button',{name:'Enter',exact:true}).click({timeout:3500});
  guesses++;
  await new Promise(r=>setTimeout(r,500));
  await frame.locator('body').getByText(new RegExp((7-guesses)+' guesses? left|out of guesses|you win|daily complete','i')).first().waitFor({timeout:2500}).catch(()=>{});
  const share=frame.getByRole('button',{name:'Share',exact:true});
  if(await share.isVisible())break;
 }
 const share=frame.getByRole('button',{name:'Share',exact:true});
 await share.waitFor({timeout:10000});
 await share.click({timeout:5000});
 for(let i=0;i<20&&!captured.some(v=>/\bdordle\b/i.test(v));i++)await new Promise(r=>setTimeout(r,250));
 const actual=captured.find(v=>/\bdordle\b/i.test(v)&&/[🟩🟨⬛⬜]/u.test(v));
 assert.ok(actual,'Publisher share payload was not observable; physical device clipboard remains unverified');
 // Only display the share header and emoji rows (no answers or player data).
 const safe=actual.split('\n').filter(l=>/^\s*(?:[🟩🟨⬛⬜]\s*)+$/u.test(l)||/\bdordle\b/i.test(l)&&/#[\d,]+|\d+\/7/.test(l));
 console.log('Native export formatted payload:',JSON.stringify(safe.join('\n')));
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const checked=validateResult('dordle',actual,date,{source:'paste'});
 console.log('Score import:',JSON.stringify(checked.ok?{ok:true,puzzle:checked.result.puzzle,summary:checked.result.summary,details:checked.result.details}:{ok:false,code:checked.code,message:checked.message}));
 assert.ok(checked.ok,'Actual publisher text was not recognized');
 assert.equal(checked.result.puzzle,Number(number));
 console.log('PASS: iPhone-profile WebKit guest Daily play, publisher share payload, Game Club validation (not physical iOS clipboard). Wrapper loaded: '+wrapperLoaded+'');
}finally{await context.close();await browser.close()}
