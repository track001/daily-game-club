export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseInvite(value){
 let s=String(value||'').trim();
 try{const u=new URL(s);s=u.searchParams.get('friend')||''}catch{}
 if(UUID.test(s))return {code:s};
 const short=s.replace(/[\s-]/g,'').toUpperCase();
 return /^[A-F0-9]{12}$/.test(short)?{short}:null;
}
