// Format recognition is not proof of an authentic score or puzzle date.
export function recognizeResult(game, raw){
 const s=String(raw||'').normalize('NFKC').replace(/\uFE0F/g,'').trim();
 const names={cruxle:/\bcruxle\b/i,wordle:/\bwordle\b/i,worldle:/\bworldle\b/i,travle:/\btravle\b/i,queens:/\bqueens\b/i,crossclimb:/\bcrossclimb\b/i,pinpoint:/\bpinpoint\b/i,tango:/\btango\b/i,zip:/\bzip\b/i,connections:/\bconnections\b/i,mini:/\b(?:the mini|mini crossword)\b/i,contexto:/\bcontexto\b/i,krillion:/\bkrillion\b/i,overwatchdle:/\b(?:overwatchdle|owdle)\b/i,valdle:/\b(?:valdle|valorantdle)\b/i,chessle:/\b(?:chessle|chessdle)\b/i,loldle:/\bloldle\b/i,pokedle:/\bpok[eé]dle\b/i,gamedle:/\bgamedle\b/i};
 const name=names[game];
 if(!name?.test(s))return null;
 const puzzle=s.match(/#\s*(\d[\d,]*)\b/)||s.match(/\b(?:wordle|cruxle|worldle)\s+(\d[\d,]*)\s+[1-6X]\s*\/\s*6/i);
 const add=summary=>({summary,puzzle:puzzle?.[1]?.replaceAll(',','')||null,text:summary+(puzzle?'\nPuzzle #'+puzzle[1].replaceAll(',',''):'')});
 if(['wordle','cruxle','worldle','pinpoint','chessle'].includes(game)){
  const max=game==='pinpoint'?5:6;
  const frac=s.match(new RegExp('(?:^|[^\\d])([1-'+max+'X])\\s*/\\s*'+max+'(?!\\d)','i'));
  const guessed=s.match(/(?:solved|completed|guessed|got it)\s+(?:in\s+)?([1-6])\s+(?:guesses|attempts|tries)/i);
  const n=frac?.[1]||guessed?.[1];
  if(n==='X'||n==='x')return add('Not solved · '+max+' attempts');
  if(n&&Number(n)<=max)return add('Solved in '+n+'/'+max+' guesses');
 }
 if(game==='travle'){
  const m=s.match(/(?:^|\s)\+\s*(\d{1,3})(?!\d)/);
  if(m)return add('+'+Number(m[1])+' extra guesses');
  if(/\b(?:failed|not solved|gave up)\b/i.test(s))return add('Not solved');
 }
 if(['queens','crossclimb','tango','zip','mini'].includes(game)){
  // Require a puzzle/result context rather than mistaking an arbitrary clock or URL for a score.
  const match=s.match(/(?:\|\s*|(?:time|solved in|completed in|finished in)\s*:?\s*)(\d{1,3}):([0-5]\d)(?![:\d])/i)
   ||(puzzle?s.match(/(?:^|\s)(\d{1,3}):([0-5]\d)(?![:\d])/):null);
  if(match)return add('Solved in '+Number(match[1])+':'+match[2]);
 }
 if(game==='connections'){
  const lines=s.split('\n').map(x=>x.trim()).filter(x=>/^(?:🟨|🟩|🟦|🟪){4}$/u.test(x));
  const solved=new Set(lines.filter(x=>new Set([...x]).size===1).map(x=>[...x][0]));
  if(solved.size===4)return add('4/4 groups · '+(lines.length-4)+' mistakes');
  if(lines.length>=4&&lines.length-solved.size===4)return add(solved.size+'/4 groups · 4 mistakes');
  const count=s.match(/([0-4])\s*\/\s*4\s+groups/i),mistakes=s.match(/([0-4])\s+mistakes?/i);
  if(count&&mistakes)return add(count[1]+'/4 groups · '+mistakes[1]+' mistakes');
 }
 if(game==='contexto'){
  const m=s.match(/(?:in|with)\s+(\d{1,5})\s+guesses/i);
  if(m&&Number(m[1])>0)return add('Solved in '+Number(m[1])+' guesses');
 }
 if(game==='krillion'){
  const m=s.match(/\b(\d[\d,]*(?:\.\d+)?)\s+(?:points|pts)\b/i);
  if(m)return add(m[1]+' points');
 }
 if(['overwatchdle','valdle','loldle','pokedle','gamedle'].includes(game)){
  // Accept a single explicit success/attempt count, not a multi-mode summary.
  const counts=[...s.matchAll(/(?:solved|completed|guessed|got it)\s+(?:in\s+)?(\d{1,3})\s+(?:guesses|attempts|tries)/gi)];
  if(counts.length===1&&Number(counts[0][1])>0)return add('Solved in '+Number(counts[0][1])+' guesses');
 }
 // Canonical lines saved by earlier format matches are intentionally not revalidated as evidence.
 return null;
}
