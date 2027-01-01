import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateResult,expectedPuzzle,publisherToday} from '../src/result-format.js';
import {calendarDate,activeZone,deviceZone,zoneChoices} from '../src/time-zone.js';
import {resultFixtures} from './library-fixtures.js';
const ids=[...readFileSync(new URL('../src/games.js',import.meta.url),'utf8').matchAll(/\{id:'([^']+)'/g)].map(m=>m[1]);
const day='2026-12-30';
test('all library titles have a score fixture; paste and screenshot evidence, invalid boards and wrong game rejected',()=>{
 assert.equal(ids.length,26);assert.equal(new Set(ids).size,26);assert.deepEqual([...ids].sort(),Object.keys(resultFixtures).sort());
 for(const id of ids){
   const raw=resultFixtures[id](day);
   for(const source of ['paste','screenshot']){
     const r=validateResult(id,raw,day,{source,confidence:95});
     assert.equal(r.ok,true,id+' '+JSON.stringify(r));assert.match(r.result.text,source==='paste'?/Pasted share text/:/Screenshot supplied/);
   }
   assert.equal(validateResult(id,raw,day,{source:'screenshot',confidence:20}).ok,false,id);
   assert.equal(validateResult(id,'A blank puzzle board',day).ok,false,id);
 }
});
test('new formats reject incomplete games, wrong day and contradictory scores',()=>{
 assert.equal(expectedPuzzle('noillirk',day),95);
 assert.equal(validateResult('noillirk','Noillirk 🎈 The Daily Climb · No. 94 · 7,063m\n🟨🟥🟧🟥🟨🟩🟥',day).code,'wrong-puzzle');
 assert.equal(validateResult('noillirk','Noillirk The Daily Climb · No. 95 · 7,063m\n🟨🟥',day).ok,false);
 assert.equal(validateResult('perceptle','Perceptle #166 Daily complete\nFinal score: 105/100',day).ok,false);
 assert.equal(validateResult('perceptle','Perceptle #166 Final score: 90/100\nCount: 20\nTrack: 20\nAngle: 20\nTempo: 20\nSplit: 20',day).ok,false);
 assert.equal(validateResult('redactle','Redactle #1729\n36 guesses',day).ok,false);
 assert.equal(validateResult('redactle','I solved Redactle #1729 in 36 guesses with an accuracy of 101%',day).ok,false);
 assert.equal(validateResult('framed','Framed #1755\n🎥 🟥 🟩 🟥 ⬛ ⬛ ⬛',day).ok,false);
 assert.equal(validateResult('framed','Framed #1755\n🎥 🟥 🟥 🟥 🟥 🟥 🟥',day).result.outcome,'fail');
 // Observed actual terminal Framed panel during public guest play; no answer saved.
 assert.equal(validateResult('framed','FRAMED #1755\nNot solved in 6 guesses',day,{source:'screenshot'}).result.outcome,'fail');
 assert.equal(validateResult('poople','Poople #503 Completed in 4 moves\nShortest path: 5 moves',day).ok,false);
 assert.equal(validateResult('poople','Poople #503 3 moves so far',day).ok,false);
 // Observed complete Poople #504 result panel on Dec 31. Native Copy results returned an error.
 const poople=validateResult('poople','Poople 💩 #504\nCongratulations!\nYou used 8 moves.\nThe best solution was 6 moves.','2026-12-31',{source:'screenshot'});
 assert.equal(poople.ok,true);assert.equal(poople.result.summary,'Solved in 8 moves');assert.ok(poople.result.details.includes('Shortest path: 6 moves'));assert.equal(poople.result.puzzle,504);
 assert.equal(validateResult('poople','Poople #504\nCongratulations!\nYou used 5 moves.\nThe best solution was 6 moves.','2026-12-31').ok,false);
 // Real publisher terminal panels observed Dec 31. No answer or clipboard content stored.
 assert.equal(validateResult('contexto','Contexto 12/31/2026\nYou gave up in 0 guesses.','2026-12-31',{source:'screenshot'}).result.outcome,'fail');
 assert.equal(validateResult('redactle','You gave up on Redactle #1730','2026-12-31',{source:'screenshot'}).result.outcome,'fail');
 assert.equal(validateResult('geoguessr','GeoGuessr Daily Challenge 2026-12-30\nFinal score: 25,001/25,000',day).ok,false);
 assert.equal(validateResult('geoguessr','GeoGuessr Daily Challenge 2026-12-31\nFinal score: 18,500/25,000',day).code,'wrong-date');
 assert.equal(validateResult('geoguessr','GeoGuessr Daily Challenge 2026-12-30\nFinal score: 18,500/25,000\n3/5 rounds',day).ok,false);

});
test('device or manual zone respects local midnight, daylight saving, and independent publisher dates',()=>{
 const now=new Date('2026-12-31T02:00:00Z');
 assert.equal(calendarDate('America/Denver',now),'2026-12-30');
 assert.equal(calendarDate('Asia/Tokyo',now),'2026-12-31');
 assert.equal(calendarDate('America/Los_Angeles',new Date('2026-07-01T07:01:00Z')),'2026-07-01');
 assert.equal(publisherToday('noillirk','2026-12-30',now),'2026-12-31');
 assert.equal(publisherToday('queens','2026-12-31',now),'2026-12-30');
 assert.equal(activeZone(null),deviceZone());assert.equal(activeZone('invalid'),deviceZone());
 assert.ok(zoneChoices('America/Denver').includes('America/Denver'));
});

test('all 26 game destinations and publisher labels use the same HTTPS playable URL',async()=>{
 const source=readFileSync(new URL('../src/games.js',import.meta.url),'utf8').replaceAll('import.meta.env.BASE_URL','"/daily-game-club/"');
 const {games,sourceFor}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 assert.equal(games.length,26);
 for(const game of games){
   const url=new URL(game.url);
   assert.equal(url.protocol,'https:',game.id);
   assert.doesNotMatch(url.pathname,/(^|\/)(about|faq|privacy|repo|help)(\/|$)/i,game.id);
   assert.equal(sourceFor(game).url,game.url,game.id);
 }
 const direct={dordle:'https://dordle.io/',contexto:'https://contexto.me/en/daily',perceptle:'https://perceptle.io/',valdle:'https://www.valdle.gg/guessAgent',loldle:'https://loldle.net/classic',pokedle:'https://pokedle.net/classic',gamedle:'https://www.gamedle.wtf/classic?lang=en'};
 for(const [id,url] of Object.entries(direct))assert.equal(games.find(g=>g.id===id).url,url,id);
});
