/* Only normalized result fields from the five daily games. No puzzle contents,
 * cookies, identity information, APIs, network requests, or publisher writes. */
(function(root){
 'use strict';
 const DAY=86400000;
 const ANCHORS={queens:['2024-05-01',1],crossclimb:['2024-05-01',1],pinpoint:['2024-05-01',1],tango:['2024-10-08',1],zip:['2025-03-18',1]};
 const TITLES={queens:'Queens',crossclimb:'Crossclimb',pinpoint:'Pinpoint',tango:'Tango',zip:'Zip'};
 const CLUB='https://track001.github.io/daily-game-club/';
 function gameFor(url){
  try{const u=new URL(url);if(u.protocol!=='https:'||!['www.linkedin.com','linkedin.com'].includes(u.hostname))return null;
   return /^\/games\/(queens|crossclimb|pinpoint|tango|zip)\/?$/i.exec(u.pathname)?.[1]?.toLowerCase()||null
  }catch{return null}
 }
 function dateFor(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part=t=>parts.find(p=>p.type===t)?.value;
  return part('year')+'-'+part('month')+'-'+part('day');
 }
 function expected(game,date){const a=ANCHORS[game];return a?a[1]+Math.round((Date.parse(date)-Date.parse(a[0]))/DAY):null}
 function capture(url,text,now=new Date()){
  const game=gameFor(url);if(!game||typeof text!=='string')return null;
  const date=dateFor(now),number=expected(game,date),title=TITLES[game];
  // A dated game title near a terminal result is required. Never use generic
  // timers, a filled board, attempt counters, or friend/leaderboard times.
  const lines=text.normalize('NFKC').replace(/[\uFE0E\uFE0F]/g,'').replace(/\r/g,'').split('\n').map(s=>s.trim()).filter(Boolean).slice(0,1800);
  const titleRE=new RegExp('^(?:[^\\p{L}\\p{N}]*?)'+title+'\\s*(?:#|No\\.?|Puzzle\\s*#)\\s*([\\d,]+)(?=\\s|[|·]|$)','iu');
  const otherTitle=/^(?:Queens|Zip|Tango|Crossclimb|Pinpoint)\s*(?:#|No\.?|Puzzle\s*#)\s*\d/i;
  for(let i=0;i<lines.length;i++){
   const m=lines[i].match(titleRE);if(!m||Number(m[1].replaceAll(',',''))!==number)continue;
   const block=[lines[i]];
   for(let j=i+1;j<Math.min(lines.length,i+13);j++){
    if(otherTitle.test(lines[j])||/^(?:leaderboard|your connections|friends who played|today.s leaderboard|yesterday|next puzzle|more games|other games|challenge your connections|share your result|play again)\b/i.test(lines[j]))break;
    block.push(lines[j]);
   }
   // Do not accept practice, tutorial or archive pages.
   if(block.some(l=>/\b(?:practice mode|tutorial puzzle|archive puzzle|unlimited mode)\b/i.test(l)))continue;
   const raw=[title+' #'+number];
   const first=block[0].slice(m[0].length);
   const candidates=[first,...block.slice(1)].filter(Boolean);
   const fail=candidates.some(l=>/^(?:not solved|did not solve|didn't solve|failed to solve|out of guesses|game over)(?:[.!]|$)/i.test(l));
   const matches=(re)=>candidates.map(l=>l.match(re)).filter(Boolean);
   if(game==='pinpoint'){
    const guesses=matches(/^(?:solved in|completed in|got it in)\s*:?\s*([1-5])\s+guesses?\b/i);
    const compact=first.match(/^\s*(?:✅\s*)?\|\s*([1-5X])(?:\s+guesses?|\s*\/\s*5)(?:\s|$)/i);
    const count=guesses[0]?.[1]||compact?.[1]?.toUpperCase();
    const match100=candidates.some(l=>/\b100\s*%\s*match\b/i.test(l));
    if(fail||count==='X'){if(guesses.length||match100||(compact&&count!=='X'))continue;raw.push('Not solved')}
    else if(count&&count!=='X'&&(guesses.length||match100||(compact&&Number(count)<5))){raw.push('Solved in '+count+' guesses');if(match100)raw.push('100% match')}
    else continue;
   }else{
    const completed=matches(/^(?:solved in|completed in|finished in|you solved(?: it)? in)\s*:?\s*(\d{1,3}):([0-5]\d)(?![:\d])\b/i);
    const compact=first.match(/^\s*(?:✅\s*)?\|\s*(\d{1,3}):([0-5]\d)(?![:\d])\b/);
    const times=[...completed,...(compact?[compact]:[])].map(m=>Number(m[1])+':'+m[2]);
    const distinct=[...new Set(times)];
    if(fail){if(distinct.length)continue;raw.push('Not solved')}
    else if(distinct.length===1&&distinct[0]!=='0:00')raw.push('Solved in '+distinct[0]);
    else continue;
   }
   // Exact fields only; absent badges are not inferred.
   let conflicting=false;
   for(const metric of (game==='zip'?['backtracks','hints']:game==='pinpoint'?['hints']:['mistakes','hints'])){
    const stem=metric.slice(0,-1);
    const counts=new Set();
    for(const line of candidates){
     // These are the publisher's explicit badge/count phrases; no other text is persisted.
     const re=new RegExp('\\b(?:no|zero|without)\\s+'+stem+'s?\\b','i');if(re.test(line))counts.add(0);
     for(const match of line.matchAll(new RegExp('\\b(\\d{1,3})\\s+'+stem+'s?\\b|\\b'+stem+'s?\\s*:\\s*(\\d{1,3})\\b','gi')))counts.add(Number(match[1]||match[2]));
    }
    if(counts.size>1){conflicting=true;break}
    if(counts.size){const v=[...counts][0];raw.push(v===0?'No '+metric:v+' '+stem+(v===1?'':'s'))}
   }
   if(conflicting)continue;
   return {game,date,raw:raw.join('\n'),capturedAt:now.getTime()};
  }
  return null;
 }
 function key(item){return 'dgc-capture:'+item.game+':'+item.date}
 function valid(item){return !!item&&Object.hasOwn(TITLES,item.game)&&/^20\d{2}-\d{2}-\d{2}$/.test(item.date)&&typeof item.raw==='string'&&item.raw.length<600&&Number.isFinite(item.capturedAt)}
 function reviewUrl(item){return CLUB+'#dgc-import='+encodeURIComponent(JSON.stringify({game:item.game,raw:item.raw,date:item.date}))}
 root.DGC=Object.freeze({capture,gameFor,dateFor,expected,key,valid,reviewUrl,TITLES,CLUB});
})(globalThis);
