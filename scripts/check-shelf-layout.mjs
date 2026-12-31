// Development-only browser regression check. Uses a fresh local guest profile,
// serves the production build locally, and blocks third-party network requests.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,join} from 'node:path';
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
 let port;for(let i=0;i<80;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await pause(100)}}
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
}finally{
 try{ws?.close()}catch{};proc?.kill();await new Promise(r=>server.close(r));await pause(250);await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
