import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {approvedGameDestinations,pausedGames,gameLaunchUrl,gamePauseReason,gameFrameSandbox} from '../src/game-security.js';
import {auditDestination} from '../scripts/audit-game-destinations.mjs';

test('all 25 titles match a separate exact HTTPS launch registry; paused game never links out',async()=>{
 const source=readFileSync(new URL('../src/games.js',import.meta.url),'utf8').replaceAll('import.meta.env.BASE_URL','"/daily-game-club/"');
 const {games}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 assert.equal(games.length,25);assert.equal(Object.keys(approvedGameDestinations).length,25);
 for(const game of games){
  assert.equal(approvedGameDestinations[game.id],game.url);
  assert.equal(new URL(game.url).protocol,'https:');
  if(Object.hasOwn(pausedGames,game.id)){assert.equal(gameLaunchUrl(game),null);assert.ok(gamePauseReason(game));continue}
  assert.equal(gameLaunchUrl(game),game.url);
  for(const url of ['http://'+new URL(game.url).hostname,'https://evil.example/','javascript:alert(1)',game.url+'?redirect=evil',game.url.replace('https://','https://user@')])assert.equal(gameLaunchUrl({...game,url}),null);
 }
 assert.equal(gameLaunchUrl({id:'unknown',url:'https://evil.example/'}),null);
 assert.equal(gameLaunchUrl({id:'worldle',url:approvedGameDestinations.worldle}),null);
 assert.equal(gameLaunchUrl({id:'toString',url:'https://evil.example/'}),null);
 assert.ok(!/allow-popups|allow-top-navigation|allow-downloads/.test(gameFrameSandbox));
});

test('audit stops before any off-origin redirect, insecure scheme, port change or malformed URL',async()=>{
 for(const location of ['https://unexpected.example/','http://poople.io/','https://poople.io:444/','https://poople.io.evil.example/','https://secret@poople.io/','javascript:alert(1)','https://[']){
  const requests=[];const result=await auditDestination('poople','https://poople.io/',{request:async(url,init)=>{requests.push(url);assert.equal(init.redirect,'manual');return new Response(null,{status:302,headers:{location}})}});
  assert.equal(result.status,'review',location);assert.deepEqual(requests,['https://poople.io/']);
 }
});
test('audit does not equate reachability with safety and flags changed paths, errors and loops',async()=>{
 let count=0;
 const checked=await auditDestination('test','https://example.com/play',{request:async()=>{count++;return count===1?new Response(null,{status:302,headers:{location:'/changed'}}):new Response(null,{status:200})}});
 assert.equal(checked.status,'review');assert.equal(count,2);
 assert.equal((await auditDestination('test','https://example.com/play',{request:async()=>new Response(null,{status:403})})).status,'unverified');
 assert.equal((await auditDestination('test','https://example.com/play',{request:async()=>{throw Error('network')}})).status,'unverified');
 assert.equal((await auditDestination('test','https://example.com/play',{request:async()=>new Response(null,{status:302,headers:{location:'/play'}})})).status,'unverified');
 assert.match((await auditDestination('test','https://example.com/play',{request:async()=>new Response(null,{status:200})})).detail,/ads and browser redirects not verified/);
});
