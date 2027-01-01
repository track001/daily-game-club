import test from 'node:test';
import assert from 'node:assert/strict';
import {validateResult,expectedPuzzle,publisherToday} from '../src/result-format.js';
import {readBrowserImport,SHORTCUT_SCRIPT} from '../src/browser-import.js';
import vm from 'node:vm';
const day='2026-12-30';
const check=(game,raw,source='paste',date=day)=>validateResult(game,raw,date,{source});
test('calendar anchors and Pacific release boundary',()=>{
 assert.equal(expectedPuzzle('queens',day),974);assert.equal(expectedPuzzle('zip',day),653);assert.equal(expectedPuzzle('tango',day),814);assert.equal(expectedPuzzle('wordle',day),2020);assert.equal(expectedPuzzle('connections',day),1298);assert.equal(expectedPuzzle('krillion',day),168);assert.equal(expectedPuzzle('travle',day),1477);
 assert.equal(publisherToday('queens',day,new Date('2026-12-30T07:30:00Z')),'2026-12-29');
});
test('Queens: final score, explicit badges, missing badges, old and live boards',()=>{
 const good=check('queens','Queens #974 | 0:14\nNo mistakes & no hints');
 assert.equal(good.ok,true);assert.deepEqual(good.result.details,['No mistakes','No hints']);
 assert.match(good.result.text,/Pasted share text/);
 assert.equal(check('queens','Queens #974\nSolved in 0:14','screenshot').ok,true);
 assert.match(check('queens','Queens #974\nSolved in 0:14','screenshot').result.text,/Screenshot supplied/);
 assert.deepEqual(check('queens','Queens #974 | 0:14').result.details,['Mistakes not shown','Hints not shown']);
 assert.equal(check('queens','Queens #140\nIncredible speed!\nSolved in 0:14','screenshot').code,'wrong-puzzle');
 assert.equal(check('queens','','screenshot').ok,false);
 assert.equal(check('queens','Queens #974 Timer 0:14').ok,false);
 assert.equal(check('queens','Zip #653 | 0:14').ok,false);
 assert.equal(check('queens','Queens #974 | 0:14\nNo mistakes\n3 mistakes').ok,false);
 assert.equal(check('queens','Queens #974 | 0:14\nFailed to solve').ok,false);
});
test('Zip captures backtracks and hints, timed games require completion',()=>{
 assert.deepEqual(check('zip','Zip #653 | 0:16\nWith no backtracks').result.details,['No backtracks','Hints not shown']);
 assert.deepEqual(check('zip','Zip #653 | 0:22\nWith 2 backtracks\nNo hints').result.details,['2 backtracks','No hints']);
 assert.equal(check('zip','Zip #653 | 0:60').ok,false);
 assert.equal(check('tango','Tango #814 | 0:29\nNo mistakes & no hints').ok,true);
 assert.equal(check('crossclimb','Crossclimb #974 | 1:20\nNo hints').ok,true);
 assert.equal(check('pinpoint','Pinpoint #974 | 5 guesses\n100% match 📌').result.outcome,'win');
 assert.equal(check('pinpoint','Pinpoint #974 | X/5').result.outcome,'fail');
 assert.equal(check('pinpoint','Pinpoint #974 | 5 guesses').ok,false);
});
test('Wordle and Connections distinguish outcomes and reject contradictory grids',()=>{
 assert.equal(check('wordle','Wordle 2,020 3/6*\n⬜⬜🟨⬜⬜\n🟩⬜🟩⬜🟩\n🟩🟩🟩🟩🟩').result.outcome,'win');
 assert.equal(check('wordle','Wordle 2,020 X/6').result.outcome,'fail');
 assert.equal(check('wordle','Wordle 2020 2/6\n🟩🟩🟩🟩🟩').ok,false);
 assert.equal(check('wordle','Wordle 2020 X/6\n🟩🟩🟩🟩🟩').ok,false);
 assert.equal(check('connections','Connections\nPuzzle #1298\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟪🟪🟪🟪\n🟦🟦🟦🟦').result.outcome,'win');
 assert.equal(check('connections','Connections #1298\n🟨🟨🟨🟩\n🟩🟩🟩🟨\n🟪🟪🟪🟦\n🟦🟦🟦🟪').result.outcome,'fail');
 assert.equal(check('connections','Connections #1298\n🟨🟨🟨🟨').ok,false);
});
test('remaining library game result examples and unknown-date labels',()=>{
 const cases=[
 ['travle','travle #1477 +0 (Perfect)'],
 ['krillion','Krillion #168 🦐\n170\n🫧⬛🫧🐟🦑🐟🐟'],
 ['cruxle','Cruxle #123 3/6'],
 ['worldle','#Worldle #1804 (30.12.2026) X/6 (83%)'],
 ['mini','The Mini 2026-12-30\nSolved in 1:34'],
 ['contexto','I played contexto.me #123 and got it in 30 guesses'],
 ['chessle','Chessle #100 Expert 4/6'],
 ['overwatchdle','Overwatchdle Classic solved in 3 guesses'],
 ['valdle','Valdle Agent solved in 5 guesses'],
 ['loldle',"I've completed all the modes of #LoLdle today:\n❓ Classic: 8\n💬 Quote: 1\n🔥 Ability: 1 ✓"],
 ['pokedle','Pokédle Card solved in 4 guesses'],
 ['gamedle','Gamedle Cover solved in 2 guesses'],
 ];
 for(const [g,r] of cases)assert.equal(check(g,r).ok,true,g+' '+JSON.stringify(check(g,r)));
 assert.equal(check('krillion','Krillion #168 🦐\n700\n🫧⬛🫧🐟🦑🐟🐟').ok,false);
 assert.equal(check('mini','The Mini\nSolved in 1:34').ok,false);
 assert.equal(check('worldle','#Worldle #1804 (29.12.2026) X/6 (83%)').ok,false);
 assert.equal(check('overwatchdle','Overwatchdle board Genji').ok,false);
 assert.equal(check('cruxle','Cruxle #123 3/6').result.dateChecked,false);
});
test('browser import only accepts supported IDs and requires user review',()=>{
 let result;
 vm.runInNewContext(SHORTCUT_SCRIPT,{location:{hostname:'www.linkedin.com',pathname:'/games/queens/'},document:{body:{innerText:'Queens #974\nSolved in 0:14\nMade no mistakes\nNo hints\nPrivate profile name and secret details'}},completion(v){result=v}});
 assert.ok(result.startsWith('https://track001.github.io/daily-game-club/#dgc-import='));
 const data=readBrowserImport(new URL(result).hash);assert.equal(data.game,'queens');assert.doesNotMatch(data.raw,/Private profile/);assert.equal(check(data.game,data.raw,'import').ok,true);
 assert.ok(readBrowserImport('#dgc-import=garbage').error);
 vm.runInNewContext(SHORTCUT_SCRIPT,{location:{hostname:'example.org',pathname:'/games/queens/'},document:{body:{innerText:'Queens #974\nSolved in 0:14'}},completion(v){result=v}});assert.equal(result,'');
 vm.runInNewContext(SHORTCUT_SCRIPT,{location:{hostname:'www.linkedin.com',pathname:'/games/queens/'},document:{body:{innerText:'Queens #974\nTime 0:14\nUnsolved grid'}},completion(v){result=v}});assert.equal(result,'');
});

test('Dordle supports daily two-board results and rejects practice and contradictory rows',()=>{
 const win=check('dordle','Daily Dordle #0128 2&3/7\n⬜⬜🟨⬜⬜ ⬜⬜⬜🟨⬜\n🟩🟩🟩🟩🟩 ⬜🟩⬜⬜⬜\n⬛⬛⬛⬛⬛ 🟩🟩🟩🟩🟩');
 assert.equal(win.ok,true);assert.equal(win.result.puzzle,128);assert.equal(win.result.summary,'Solved in 3/7 guesses');assert.deepEqual(win.result.details,['Left: 2/7 guesses','Right: 3/7 guesses']);assert.equal(win.result.dateChecked,false);
 assert.equal(check('dordle','Daily Dordle 1234 6&4/7').result.outcome,'win');
 assert.equal(check('dordle','Daily Dordle 1234 5&X/7').result.outcome,'fail');
 assert.equal(check('dordle','Daily Dordle 1234 X&5/7').result.outcome,'fail');
 assert.equal(check('dordle','Daily Dordle 1234 X&X/7').result.outcome,'fail');
 for(const raw of ['Free Dordle 1234 5&6/7','Dordle #1234 5&6/7','Daily Dordle 1234 8&6/7','Daily Dordle 1234 6/7','Daily Dordle 1234 4&4/7','Daily Dordle 1234 2&3/7\n🟩🟩🟩🟩🟩 ⬜⬜⬜⬜⬜'])assert.equal(check('dordle',raw).ok,false,raw);
 assert.equal(check('dordle','Daily Dordle 1234 4&6/7\n2026-12-29').code,'wrong-date');
});

test('Dordle.io daily result panel and paired grid, including failure',()=>{
 const prefix='Dordle Unlimited\nDaily #1803\nOut of guesses\n';
 const grid=Array(7).fill('⬜🟨⬜⬜⬜ ⬜⬜🟨⬜⬜').join('\n');
 const loss=check('dordle',prefix+grid);
 assert.equal(loss.ok,true);assert.deepEqual(loss.result.details,['Left: Not solved','Right: Not solved']);
 assert.equal(check('dordle',prefix+'Board 1\nmissed\nBoard 2\nmissed','screenshot').result.outcome,'fail');
 const win=check('dordle','Dordle Unlimited Daily #1803\n⬜⬜⬜⬜⬜ ⬜⬜⬜⬜⬜\n🟩🟩🟩🟩🟩 ⬜⬜⬜⬜⬜\n⬛⬛⬛⬛⬛ 🟩🟩🟩🟩🟩');
 assert.equal(win.ok,true);assert.equal(win.result.summary,'Solved in 3/7 guesses');
 assert.equal(check('dordle','Dordle Unlimited Daily #1803 3&5/7').ok,true);
 assert.equal(check('dordle','Dordle Unlimited Daily #1803 5 guesses left').ok,false);
 assert.equal(check('dordle','Dordle Unlimited Sequence #1803 4&6/7').ok,false);
});
