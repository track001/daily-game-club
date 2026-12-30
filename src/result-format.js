// Local evidence checks, not publisher authentication. Calendar anchors are documented in README.
// Never store puzzle answers, picture contents, or unrelated page text.
const NAMES={cruxle:/\bcruxle\b/i,wordle:/\bwordle\b/i,worldle:/\bworldle\b/i,travle:/\btravle\b/i,queens:/\bqueens\b/i,crossclimb:/\bcrossclimb\b/i,pinpoint:/\bpinpoint\b/i,tango:/\btango\b/i,zip:/\bzip\b/i,connections:/\bconnections\b/i,mini:/\b(?:the mini|mini crossword)\b/i,contexto:/\bcontexto\b/i,krillion:/\bkrillion\b/i,overwatchdle:/\b(?:overwatchdle|owdle)\b/i,valdle:/\b(?:valdle|valorantdle)\b/i,chessle:/\b(?:chessle|chessdle)\b/i,loldle:/\bloldle\b/i,pokedle:/\bpok[eé]dle\b/i,gamedle:/\bgamedle\b/i};
const TITLE={cruxle:'Cruxle',wordle:'Wordle',worldle:'Worldle',travle:'Travle',queens:'Queens',crossclimb:'Crossclimb',pinpoint:'Pinpoint',tango:'Tango',zip:'Zip',connections:'Connections',mini:'The Mini',contexto:'Contexto',krillion:'Krillion',overwatchdle:'Overwatchdle',valdle:'Valdle',chessle:'Chessle',loldle:'LoLdle',pokedle:'Pokédle',gamedle:'Gamedle'};
const LI=['queens','crossclimb','pinpoint','tango','zip'];
const TIMED=['queens','crossclimb','tango','zip','mini'];
const ANCHORS={queens:['2024-05-01',1],crossclimb:['2024-05-01',1],pinpoint:['2024-05-01',1],tango:['2024-10-08',1],zip:['2025-03-18',1],wordle:['2026-12-30',2020],connections:['2026-12-30',1298],travle:['2026-12-29',1476],krillion:['2026-12-30',168]};
const FAN_MODES={overwatchdle:['Classic','Ability','Quote','Emoji'],valdle:['Agent','Map','Rank','Ability','Weapon','Quote'],loldle:['Classic','Quote','Ability','Emoji','Splash'],pokedle:['Classic','Card','Description','Silhouette'],gamedle:['Classic','Cover','Artwork','Character','Guess']};
export const evidenceLabel={screenshot:'Screenshot supplied',paste:'Pasted share text',import:'Browser import (unverified)',manual:'Self-reported text'};
export const scoreHints={
 queens:'Share the results panel with the Queens puzzle number, solve time, and any no-mistakes or no-hints badges. A blank or solved board alone is not a result.',
 zip:'Share the Zip puzzle number, solve time, and backtrack count or no-backtracks badge. No-hints is recorded only when shown.',
 tango:'Share the Tango puzzle number, solve time, and any mistakes/hints badges.',
 crossclimb:'Share the Crossclimb puzzle number, solve time, and any mistakes/hints badges.',
 pinpoint:'Share the Pinpoint puzzle number, guesses or final failure, and match result/no-hints when shown.',
 wordle:'Paste the Wordle number and 1–6/6 or X/6. Include the colored guess rows when copying from the game.',
 cruxle:'Use the completed result with Cruxle, the attempt count or X/6, and the puzzle number or date if provided.',
 worldle:'Use the numbered daily share result with 1–6/6 or X/6 and the printed puzzle date.',
 connections:'Paste the puzzle number and colored guess rows; a failed result ends after four mistakes.',
 mini:'Use the dated Mini completion screen showing the elapsed time, not a filled crossword.',
 travle:'Use the numbered daily share result showing extra guesses (+0, +1, etc.) or an explicit failure.',
 krillion:'Use the numbered Daily Dive results with total points and all seven rarity symbols when available.',
 contexto:'Use the numbered completion screen showing guesses and hints, or an explicit gave-up result.',
 chessle:'Include the daily puzzle number, Normal or Expert mode, and the attempt result (including X/6).',
 overwatchdle:'Use the completed share result and identify the game mode and number of guesses.',
 valdle:'Use the completed share result and identify the game mode and number of guesses.',
 loldle:'Use the completed results with named game modes and their attempt counts.',
 pokedle:'Use the completed share result and identify the game mode and number of guesses.',
 gamedle:'Use the completed share result and identify the mode and attempt count.',
};
function validDate(date){return /^\d{4}-\d{2}-\d{2}$/.test(date||'')&&Number.isFinite(Date.parse(date))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date}
export function publisherToday(game,fallback,now=new Date()){const zone=LI.includes(game)?'America/Los_Angeles':game==='krillion'?'America/New_York':null;return zone?new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now):fallback;}
export function expectedPuzzle(game,date){const a=ANCHORS[game];if(!a||!validDate(date))return null;const n=a[1]+Math.round((Date.parse(date)-Date.parse(a[0]))/86400000);return n>0?n:null}
const noMatch=(code,message,extra={})=>({ok:false,code,message,...extra});
const norm=raw=>String(raw||'').normalize('NFKC').replace(/[\uFE0E\uFE0F]/g,'').replace(/\r\n?/g,'\n').trim();
function dateIn(s){const iso=s.match(/\b(20\d{2}-\d{2}-\d{2})\b/);if(iso&&validDate(iso[1]))return iso[1];const dm=s.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/);if(dm){const d=dm[3]+'-'+dm[2].padStart(2,'0')+'-'+dm[1].padStart(2,'0');if(validDate(d))return d}const us=s.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);if(us){const d=us[3]+'-'+us[1].padStart(2,'0')+'-'+us[2].padStart(2,'0');if(validDate(d))return d}return null}
const fail=/\b(?:not solved|did not solve|didn't solve|failed to solve|failed|gave up|game over|out of guesses|unsolved)\b/i;
const success=/\b(?:solved in|completed in|finished in|guessed in|got it in|successfully completed|puzzle complete|puzzle solved|congratulations|you solved)\b/i;
function flags(s,game){const f=[];const nm=/\b(?:no mistakes|0 mistakes|made no mistakes|mistakes\s*:\s*0)\b/i.test(s);const m=s.match(/\b(\d+)\s+mistakes?\b/i)||s.match(/\bmistakes\s*:\s*(\d+)\b/i);const nh=/\b(?:no hints|0 hints|hints\s*:\s*0|without hints)\b/i.test(s);const h=s.match(/\b(\d+)\s+hints?\b/i)||s.match(/\bhints\s*:\s*(\d+)\b/i);if(nm&&m&&Number(m[1])>0||nh&&h&&Number(h[1])>0)return null;if(['queens','tango','crossclimb'].includes(game)){if(nm)f.push('No mistakes');else if(m)f.push(Number(m[1])+' mistake'+(Number(m[1])===1?'':'s'));else f.push('Mistakes not shown')}if(game==='zip'){const nb=/\b(?:no backtracks|zero backtracks|0 backtracks|backtracks?\s*:\s*0)\b/i.test(s);const b=s.match(/\b(\d+)\s+backtracks?\b/i)||s.match(/\bbacktracks?\s*:\s*(\d+)\b/i);if(nb&&b&&Number(b[1])>0)return null;f.push(nb?'No backtracks':b?Number(b[1])+' backtrack'+(Number(b[1])===1?'':'s'):'Backtracks not shown')}if(LI.includes(game)||['contexto','travle'].includes(game)){if(nh)f.push('No hints');else if(h)f.push(Number(h[1])+' hint'+(Number(h[1])===1?'':'s'));else if(LI.includes(game))f.push('Hints not shown')}return f}
export function validateResult(game,raw,date,options={}){
 const source=options.source||'manual';const s=norm(raw);const name=NAMES[game];const expected=expectedPuzzle(game,date);
 if(date&&!validDate(date))return noMatch('date','Choose a valid puzzle date.');
 if(!s||s.length>4000)return noMatch('empty','Paste a complete result or choose a screenshot of the results screen.');
 if(source==='screenshot'&&options.confidence!=null&&options.confidence<55)return noMatch('unreadable','The screenshot was too unclear. Crop to the results panel or paste the game’s share text.');
 if(!name?.test(s))return noMatch('wrong-game','The selected game name was not found. A board, answer, or unrelated screenshot is not a score.');
 // Find the number adjacent to the correct title, never a random hash, streak, or URL.
 const p=new RegExp(name.source+'\\s*(?:#|No\\.?|Puzzle\\s*#|Daily Dive\\s*#)\\s*(\\d[\\d,]*)\\b','i').exec(s)
 ||(['wordle','cruxle'].includes(game)?new RegExp(name.source+'\\s+(\\d[\\d,]*)\\s+[1-6X]\\s*/\\s*6','i').exec(s):null)
 ||(game==='krillion'?s.match(/\b(?:Daily Dive|Dive)\s*#\s*(\d[\d,]*)\b/i):null);
 const puzzle=p?Number(p[1].replaceAll(',','')):null;
 const declaredDate=dateIn(s);
 if(date&&declaredDate&&declaredDate!==date)return noMatch('wrong-date','The result is dated '+declaredDate+', not '+date+'. Choose the correct puzzle date.',{foundDate:declaredDate,expected});
 if(expected!=null&&puzzle!=null&&puzzle!==expected)return noMatch('wrong-puzzle','Puzzle #'+puzzle+' does not match '+date+' (expected #'+expected+'). Choose the correct date or submit the correct daily result.',{expected,puzzle});
 if(expected!=null&&puzzle==null)return noMatch('missing-puzzle','The daily puzzle number is missing. Include the game’s numbered result screen or share text.',{expected});
 if(/\b(?:practice mode|tutorial puzzle|unlimited mode|infinite mode|puffer party)\b/i.test(s))return noMatch('practice','This appears to be a practice or alternate game mode, not the daily puzzle.');
 const calendarChecked=!!date&&expected!=null&&puzzle===expected;
 const dateChecked=calendarChecked||!!date&&declaredDate===date;
 const make=(summary,outcome,details=[])=>({ok:true,result:{summary,puzzle,outcome,details,dateChecked,calendarChecked,expected,text:TITLE[game]+(puzzle!=null?' #'+puzzle:'')+'\n'+summary+(details.length?'\n'+details.join(' · '):'')+'\n'+(evidenceLabel[source]||evidenceLabel.manual)+' · '+(calendarChecked?'Puzzle number matches calendar':dateChecked?'Printed date matches selection':'Puzzle date not checked')+' (not publisher verified)'}});
 const bad=(message)=>noMatch('invalid-result',message,{expected,puzzle});
 if(TIMED.includes(game)){
  const compact=new RegExp(name.source+'\\s*(?:#|No\\.?)\\s*\\d[\\d,]*\\s*(?:✅\\s*)?\\|\\s*(\\d{1,3}):([0-5]\\d)(?![:\\d])','i').exec(s);
  const completed=s.match(/\b(?:solved in|completed in|finished in|you solved(?: it)? in)\s*:?\s*(\d{1,3}):([0-5]\d)(?![:\d])/i);
  const t=compact||completed;
  if(fail.test(s)){if(t)return bad('This result reports both success and failure. Paste the official final result.');return puzzle!=null||declaredDate?make('Not solved','fail'):bad('A final failure result must show the puzzle identity.')}
  if(!t||+t[1]*60+ +t[2]===0)return bad('A live timer or a completed board alone is not a final score. Include “Solved in” or the official numbered share result with the time.');
  if(game==='mini'&&!declaredDate)return bad('Include the dated Mini completion result so it can be matched to the selected day.');
  const f=flags(s,game);if(!f)return bad('The performance details contradict each other. Re-copy the original result.');
  return make('Solved in '+Number(t[1])+':'+t[2],'win',f);
 }
 if(['wordle','cruxle','worldle','chessle'].includes(game)){
  const frac=s.match(/\b([1-6X])\s*\/\s*6(?!\d)/i);
  if(!frac)return bad('Include the final attempt result, such as 3/6 or X/6.');
  const n=frac[1].toUpperCase(),lost=n==='X';if(fail.test(s)&&!lost)return bad('The result reports both success and failure.');
  let details=[];
  if(game==='chessle'){const mode=s.match(/\b(normal|expert)\b/i);if(!mode)return bad('Chessle has two modes. Include Normal or Expert.');details.push(mode[1][0].toUpperCase()+mode[1].slice(1).toLowerCase()+' mode')}
  if(['wordle','cruxle'].includes(game)){
   const rows=s.split('\n').map(line=>line.trim()).filter(line=>/^[🟩🟨⬛⬜]+$/u.test(line));
   if(rows.length&&(rows.some(r=>[...r].length!==5)||rows.length!==(lost?6:Number(n))||rows.some((r,i)=>/^🟩+$/u.test(r)&&(lost||i!==rows.length-1))||(!lost&&!/^🟩{5}$/u.test(rows.at(-1)))))return bad('The colored rows contradict the attempt count or final outcome.');
   if(/\/\s*6\s*\*/.test(s))details.push('Hard mode');
  }
  const proximity=s.match(/\(([0-9]{1,3})%\)/);if(game==='worldle'&&proximity&&+proximity[1]<=100)details.push(proximity[1]+'% proximity');
  return make(lost?'Not solved · 6 attempts':'Solved in '+n+'/6 guesses',lost?'fail':'win',details)
 }
 if(game==='pinpoint'){
  const frac=s.match(/\b([1-5X])\s*\/\s*5(?!\d)/i);
  const count=s.match(/\b([1-5])\s+guesses?\b/i);
  const n=frac?.[1]?.toUpperCase()||count?.[1];const lost=n==='X'||fail.test(s);
  if(lost){if(/100\s*%\s*match/i.test(s)||success.test(s))return bad('The result reports both success and failure.');return make('Not solved · 5 clues','fail')}
  if(!n||!(/100\s*%\s*match/i.test(s)||success.test(s)||/📌/u.test(s)||Number(n)<5&&puzzle!=null&&/\|\s*[1-4]\s+guesses?/i.test(s)))return bad('Include the final guess count and successful match or an explicit failed result. Five guesses alone can be ambiguous.');
  const f=flags(s,game);return f?make('Solved in '+n+'/5 guesses','win',f):bad('Conflicting hint details.');
 }
 if(game==='connections'){
  const lines=s.split('\n').map(x=>x.trim()).filter(x=>/^(?:🟨|🟩|🟦|🟪){4}$/u.test(x));
  let groups=0,mistakes=0,ended=false;const seen=new Set();
  for(const line of lines){if(ended)return bad('Extra rows appear after the game ended.');const a=[...line];if(new Set(a).size===1){if(seen.has(a[0]))return bad('A solved color appears twice.');seen.add(a[0]);groups++;}else mistakes++;ended=groups===4||mistakes===4}
  if(lines.length){if(!ended)return bad('This looks like an unfinished Connections grid.');return make(groups+'/4 groups · '+mistakes+' mistakes',groups===4?'win':'fail')}
  const g=s.match(/\b([0-4])\s*\/\s*4\s+groups/i),m=s.match(/\b([0-4])\s+mistakes?/i);
  if(g&&m&&((+g[1]===4&&+m[1]<4)||(+g[1]<4&&+m[1]===4)))return make(g[1]+'/4 groups · '+m[1]+' mistakes',+g[1]===4?'win':'fail');
  return bad('Include all colored guess rows from the final share result or an explicit terminal group and mistake count.');
 }
 if(game==='travle'){if(fail.test(s))return make('Not solved','fail');const m=s.match(/(?:^|\s)\+\s*(\d{1,3})(?!\d)/);if(m)return make('+'+Number(m[1])+' extra guesses','win',flags(s,game)||[]);return bad('Include the final extra-guess score (+0, +1, etc.) or a failed result.')}
 if(game==='krillion'){
  const line=s.match(/\b(?:Krillion|Daily Dive|Dive)\s*#\s*\d[\d,]*(?:\s*🦐)?\s*\n\s*(\d{1,3})(?=\s*(?:\n|$))/iu);
  const pts=s.match(/\b(\d{1,3})\s+(?:points|pts)\b/i)||line;
  if(!pts||+pts[1]>700)return bad('Show the completed Daily Dive total (0–700 points).');
  const value=Number(pts[1]),tiers={'🫧':10,'🤡':15,'🐟':30,'🦑':60,'🏮':85,'🌟':100,'⬛':0};
  const icons=s.split('\n').map(x=>x.replace(/\s/g,'')).find(x=>x&&[...x].every(c=>Object.hasOwn(tiers,c)));
  if(icons&&([...icons].length!==7||[...icons].reduce((sum,c)=>sum+tiers[c],0)!==value))return bad('The seven rarity symbols and total points do not agree.');
  if(!icons&&!/\b(?:completed|finished|dive complete|final results?|share results?|share score|7\s*\/\s*7)\b/i.test(s))return bad('Include the complete seven-symbol share result or final points panel.');
  return make(value+' points · Daily Dive complete','complete',icons?['7/7 prompts recorded']:['Rarity symbols not shown'])
 }
 if(game==='contexto'){if(fail.test(s))return make('Not solved','fail',flags(s,game)||[]);const n=s.match(/\b(?:in|with)\s+(\d{1,5})\s+guesses/i);if(n&&+n[1]>0&&(/\b(?:got it|solved|completed|finished)\b/i.test(s)))return make('Solved in '+n[1]+' guesses','win',flags(s,game)||[]);return bad('Include the completion message and guesses or the explicit gave-up result.')}
 if(FAN_MODES[game]){
  const modes=FAN_MODES[game];const entries=modes.flatMap(mode=>{const m=new RegExp('(?:^|\\n)[^\\n\\w]*'+mode+'\\s*:\\s*(\\d{1,3}|X)(?:\\s*\\/\\s*\\d+)?(?:\\s|$)','im').exec(s);return m?[mode+': '+(m[1]==='X'?'Not solved':Number(m[1])+' guesses')]:[]});
  if(entries.length&&/\b(?:completed|solved|finished|share results)\b/i.test(s)&&!entries.some(e=>/: 0 guesses$/.test(e)))return make('Daily mode results','complete',entries);
  const mode=modes.find(m=>new RegExp('\\b'+m+'\\b','i').test(s));const n=s.match(/\b(?:solved|completed|guessed|got it)\s+(?:in\s+)?(\d{1,3})\s+(?:guesses|attempts|tries)/i);
  if(mode&&n&&+n[1]>0&&!fail.test(s))return make('Solved in '+n[1]+' guesses','win',[mode+' mode']);
  if(mode&&fail.test(s))return make('Not solved','fail',[mode+' mode']);
  return bad('A complete named mode result is needed. This publisher’s share format may vary; do not submit a board or answer alone.')
 }
 return bad('This game’s exact share format could not be recognized.');
}
export function recognizeResult(game,raw,date,options){const check=validateResult(game,raw,date,options);return check.ok?check.result:null;}
