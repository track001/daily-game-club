// Canonical stored results are display-only. Older or unknown formats stay readable.
export function scoreDisplay(result=''){
 const lines=String(result).split('\n').map(l=>l.trim()).filter(Boolean);
 const evidence=lines.find(l=>/^(?:Screenshot supplied|Pasted share text|Browser import|Self-reported text)/i.test(l))||'';
 const body=lines.filter(l=>l!==evidence);
 const puzzle=(body[0]||'').match(/#\s*([\d,]+)/)?.[1]||null;
 const canonical=!!evidence&&body.length>=2;
 const summary=canonical?body[1]:body.join(' · ')||'Result recorded';
 const details=canonical?body.slice(2).flatMap(l=>l.split(' · ')):[];
 const parts=summary.split(' · ');
 const status=/not solved|^[0-3]\/4 groups · 4 mistakes/i.test(summary)?'fail':/solved|complete|4\/4 groups/i.test(summary)?'complete':'recorded';
 let value=parts[0],label=parts.slice(1).join(' · ');
 const match=value.match(/^Solved in (.+?)(?: (guesses|moves))?$/i);
 if(match){value=match[1];label=match[2]||'solve time'}
 if(status==='fail'&&/not solved/i.test(summary)){value='Not solved';label=parts.slice(1).join(' · ')}
 return {puzzle,value,label,details,evidence,status};
}
export function comparisonRows(rows,players){
 const gameIds=[...new Set(rows.filter(r=>players.includes(r.user_id)).map(r=>r.game_id))];
 return gameIds.map(game_id=>({game_id,cells:players.map(user_id=>rows.find(r=>r.game_id===game_id&&r.user_id===user_id)||null)}));
}

export function missingScoreLabel(isOwn,day,puzzleDay){
 if(puzzleDay&&day>puzzleDay)return 'Upcoming puzzle';
 if(isOwn)return day===puzzleDay?'Not recorded yet':'No result recorded';
 return day===puzzleDay?'No shared result yet':'No shared result';
}
