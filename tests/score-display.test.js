import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreDisplay,comparisonRows,missingScoreLabel} from '../src/score-display.js';
test('canonical scores become clear score, details and separate evidence without dropping information',()=>{
 const v=scoreDisplay('Framed #1755\nSolved in 2/6 guesses\nClassic mode\nPasted share text · Puzzle date not checked (not publisher verified)');
 assert.equal(v.value,'2/6');assert.equal(v.label,'guesses');assert.equal(v.puzzle,'1755');assert.deepEqual(v.details,['Classic mode']);assert.match(v.evidence,/not publisher verified/);
 const t=scoreDisplay('Queens #123\nSolved in 1:03\nNo mistakes · No hints\nScreenshot supplied · Puzzle number matches calendar (not publisher verified)');
 assert.equal(t.value,'1:03');assert.equal(t.label,'solve time');assert.deepEqual(t.details,['No mistakes','No hints']);
 assert.equal(scoreDisplay('Framed #123\nNot solved · 6 attempts\nClassic mode\nSelf-reported text · Puzzle date not checked (not publisher verified)').status,'fail');
 assert.equal(scoreDisplay('Old result text').value,'Old result text');
});
test('comparison pairs same-game results only, does not fill absent private or unshared scores',()=>{
 const rows=[{game_id:'wordle',user_id:'me'},{game_id:'wordle',user_id:'friend'},{game_id:'framed',user_id:'me'},{game_id:'tango',user_id:'other'}];
 const result=comparisonRows(rows,['me','friend']);assert.equal(result.length,2);assert.deepEqual(result[0].cells.map(r=>r.user_id),['me','friend']);assert.equal(result[1].cells[1],null);
});

test('four-way comparison preserves missing private or unrecorded scores and publisher-day labels',()=>{
 const rows=[{game_id:'framed',user_id:'me'},{game_id:'framed',user_id:'b'},{game_id:'wordle',user_id:'c'}];
 const result=comparisonRows(rows,['me','a','b','c']);assert.equal(result[0].cells.length,4);assert.deepEqual(result[0].cells.map(r=>r?.user_id||null),['me',null,'b',null]);
 assert.equal(missingScoreLabel(false,'2026-12-31','2026-12-31'),'No shared result yet');assert.equal(missingScoreLabel(false,'2026-12-30','2026-12-31'),'No shared result');assert.equal(missingScoreLabel(true,'2026-12-31','2026-12-31'),'Not recorded yet');assert.equal(missingScoreLabel(true,'2026-12-30','2026-12-31'),'No result recorded');assert.equal(missingScoreLabel(false,'2027-01-01','2026-12-31'),'Upcoming puzzle');
});
