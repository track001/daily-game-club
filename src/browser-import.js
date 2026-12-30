// Import URL fragments are untrusted user input, never proof of publisher authentication.
// These fragments do not accompany the HTTP request. Strip them before rendering.
const PREFIX='#dgc-import=';
export function readBrowserImport(hash){
 if(!hash?.startsWith(PREFIX))return null;
 try{if(hash.length>8000)throw new Error('too long');const parsed=JSON.parse(decodeURIComponent(hash.slice(PREFIX.length)));if(!['queens','zip','tango','crossclimb','pinpoint'].includes(parsed.game)||typeof parsed.raw!=='string'||parsed.raw.length>4000||!parsed.raw.trim())throw new Error('invalid');const date=typeof parsed.date==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(parsed.date)&&Number.isFinite(Date.parse(parsed.date))&&new Date(parsed.date+'T00:00:00Z').toISOString().slice(0,10)===parsed.date?parsed.date:undefined;return {game:parsed.game,raw:parsed.raw,...(date?{date}:{})}}catch{return {error:'The browser import could not be read. Open the game’s final results and try again.'}}
}
// Runs only when the user invokes an Apple Shortcut from a permitted Safari page.
// No network requests, cookies, profile fields or puzzle contents are included.
export const SHORTCUT_SCRIPT=String.raw`(() => {
  const host = location.hostname;
  const match = location.pathname.match(/^\/games\/(queens|zip|tango|crossclimb|pinpoint)(?:\/|$)/i);
  if (!match || !['www.linkedin.com', 'linkedin.com'].includes(host)) return completion('');
  const id = match[1].toLowerCase();
  const name = id[0].toUpperCase() + id.slice(1);
  const text = document.body.innerText || '';
  const puzzle = text.match(new RegExp('\\b' + name + '\\s*(?:#|No\\.?)\\s*(\\d[\\d,]*)\\b', 'i'));
  if (!puzzle) return completion('');
  const result = text.slice(Math.max(0, puzzle.index - 80), puzzle.index + 1400);
  const lines = [name + ' #' + puzzle[1]];
  if (id === 'pinpoint') {
    const solved = result.match(/(?:solved in|got it in|completed in)\s+([1-5])\s+guesses?/i);
    const shared = result.match(/\|\s*([1-5])\s+guesses?/i);
    const failed = result.match(/\b(?:not solved|failed to solve|out of guesses)\b/i);
    if (failed && !solved) lines.push('Not solved');
    else if (solved) lines.push('Solved in ' + solved[1] + ' guesses');
    else if (shared && /100\s*%\s*match/i.test(result)) lines.push('Solved in ' + shared[1] + ' guesses', '100% match');
    else return completion('');
  } else {
    const time = result.match(/(?:solved in|completed in|finished in)\s*(\d{1,3}:[0-5]\d)\b/i) || result.match(/\|\s*(\d{1,3}:[0-5]\d)\b/i);
    if (!time) return completion('');
    lines.push('Solved in ' + time[1]);
  }
  const badges = result.match(/\b(?:made no mistakes|no mistakes|no hints|no backtracks|\d+\s+mistakes?|\d+\s+hints?|\d+\s+backtracks?)\b/gi) || [];
  for (const badge of [...new Set(badges.map(x => x.toLowerCase()))]) lines.push(badge);
  completion('https://track001.github.io/daily-game-club/#dgc-import=' + encodeURIComponent(JSON.stringify({game:id,raw:lines.join('\n')})));
})();`;
