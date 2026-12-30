import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {validateResult,publisherToday} from '../src/result-format.js';
import {readBrowserImport} from '../src/browser-import.js';
const coreSource=readFileSync(new URL('../extension/capture-core.js',import.meta.url),'utf8');
const queueSource=readFileSync(new URL('../extension/queue.js',import.meta.url),'utf8');
const date=new Date('2026-12-30T18:00:00Z'),day='2026-12-30';
const ctx=vm.createContext({URL,Intl,Date});vm.runInContext(coreSource,ctx);const core=ctx.DGC;
const cap=(game,text,now=date)=>core.capture('https://www.linkedin.com/games/'+game+'/',text,now);
test('capture all five supported terminal formats and send only canonical fields',()=>{
 for(const [game,text] of [
 ['queens','Queens #974\nSolved in 0:14\nMade no mistakes\nNo hints\nUnrelated full name'],
 ['zip','Zip #653\nFinished in 0:36\nWith 2 backtracks\nNo hints'],
 ['tango','Tango #814 | 0:42\nNo mistakes & no hints'],
 ['crossclimb','Crossclimb #974\nCompleted in 1:21\n1 mistake'],
 ['pinpoint','Pinpoint #974\nSolved in 3 guesses\n100% match'],
 ['pinpoint','Pinpoint #974\nOut of guesses'],
 ]){
 const item=cap(game,text);assert.ok(item,game+' '+text);assert.equal(item.date,day);assert.doesNotMatch(item.raw,/Unrelated full name/);
 const data=readBrowserImport(new URL(core.reviewUrl(item)).hash);assert.equal(data.date,day);assert.equal(validateResult(game,data.raw,data.date,{source:'import'}).ok,true);
 }
});
test('do not capture nonterminal, unscoped, old, wrong game, contradictory or leaderboard data',()=>{
 for(const t of ['Queens #974\nTimer 0:14','Queens #140\nSolved in 0:14','Queens #974\nSolved in 0:14\nNo mistakes\n2 mistakes','Queens #974\nLeaderboard\nSolved in 0:14','Queens #974\nPractice mode\nSolved in 0:14','Queens #974\nSolved in 0:00','Queens #974\nSolved in 0:60','Queens #974\nSolved in 0:14\nNot solved','Zip #653\nSolved in 0:14'])assert.equal(cap('queens',t),null,t);
 assert.equal(core.capture('https://www.linkedin.com/feed/','Queens #974\nSolved in 0:14',date),null);
 assert.equal(core.capture('https://www.linkedin.com/games/queens/archive/','Queens #974\nSolved in 0:14',date),null);
 assert.equal(core.capture('https://evil.example/games/queens/','Queens #974\nSolved in 0:14',date),null);
 assert.equal(cap('pinpoint','Pinpoint #974 | 5 guesses'),null);
 assert.equal(cap('pinpoint','Pinpoint #974 | X/5').raw,'Pinpoint #974\nNot solved');
 assert.equal(cap('zip','Zip #653\nSolved in 0:44').raw,'Zip #653\nSolved in 0:44');
});
test('use publisher Pacific date rollover and preserve capture date for later review',()=>{
 let now=new Date('2026-12-30T07:30:00Z');let item=cap('queens','Queens #973\nSolved in 0:25',now);
 assert.ok(item);assert.equal(item.date,publisherToday('queens',day,now));assert.equal(readBrowserImport(new URL(core.reviewUrl(item)).hash).date,'2026-12-29');
 assert.equal(cap('queens','Queens #974\nSolved in 0:25',now),null);
});
test('local queue deduplicates, enriches, preserves review, dismisses and expires',async()=>{
 const data={};const local={get:async k=>k===null?{...data}:Object.hasOwn(data,k)?{[k]:data[k]}:{},set:async v=>Object.assign(data,v),remove:async keys=>keys.forEach(k=>delete data[k])};
 const now=new Date(),date=core.dateFor(now),number=core.expected('queens',date);let item=cap('queens','Queens #'+number+'\nSolved in 0:14',now);
 const c=vm.createContext({URL,Intl,Date,browser:{storage:{local,onChanged:{addListener(){}}}}});vm.runInContext(coreSource,c);vm.runInContext(queueSource,c);const q=c.DGCQueue;
 assert.ok(await q.store(item));assert.equal(await q.store(item),false);assert.equal((await q.list()).length,1);
 const edited={...item,raw:item.raw.replace('0:14','0:05')};assert.equal(await q.store(edited),false);
 const full={...item,raw:item.raw+'\nNo mistakes'};assert.ok(await q.store(full));await q.reviewed(full);assert.equal((await q.list())[0].reviewed,true);await q.dismiss(full);assert.equal((await q.list())[0].dismissed,true);assert.doesNotMatch((await q.list())[0].raw,/0:14/);assert.equal(await q.store(full),false);
 data['dgc-capture:old']={...item,capturedAt:Date.now()-8*86400000};assert.equal((await q.list()).length,1)
});
test('content observer captures when the terminal panel appears and club restores queued draft',async()=>{
 const now=new Date(), today=core.dateFor(now),number=core.expected('queens',today);
 let visible='Queens #'+number+'\nTimer 0:14', scheduled, mutation, captured=null, docked=null, clubDock=null;
 const document={visibilityState:'visible',documentElement:{},body:{},querySelectorAll:()=>[{getClientRects:()=>[{}],innerText:visible}],addEventListener(){}};
 const fake=vm.createContext({URL,Intl,Date,document,location:{href:'https://www.linkedin.com/games/queens/'},window:{addEventListener(){}},MutationObserver:class{constructor(fn){mutation=fn}observe(){}disconnect(){}},setTimeout:fn=>{scheduled=fn;return 1},clearTimeout(){},setInterval(){return 1},clearInterval(){},DGCQueue:{store:async item=>{captured=item;return true}},DGCDock:{render:items=>{docked=items[0]}}});
 vm.runInContext(coreSource,fake);vm.runInContext(readFileSync(new URL('../extension/capture.js',import.meta.url),'utf8'),fake);
 await scheduled();assert.equal(captured,null);
 visible='Queens #'+number+'\nSolved in 0:14\nNo mistakes';mutation();await scheduled();assert.ok(captured);assert.equal(docked.raw,captured.raw);
 const club=vm.createContext({document,window:{addEventListener(){}},DGCQueue:{list:async()=>[captured],listen(){}},DGCDock:{render:items=>{clubDock=items[0]}}});
 vm.runInContext(readFileSync(new URL('../extension/club.js',import.meta.url),'utf8'),club);await new Promise(resolve=>setImmediate(resolve));assert.equal(clubDock.raw,captured.raw);
});
