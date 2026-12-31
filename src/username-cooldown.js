const DAY_MS=86400000;
export const USERNAME_COOLDOWN_DAYS=30;
// Stored timestamp comes from the database, never the client's clock.
export function usernameCooldown(profile,now=Date.now()){
 const raw=profile?.username_changed_at;
 const last=raw?new Date(raw):null;
 if(!last||!Number.isFinite(last.getTime()))return {last:null,next:null,days:0,locked:false};
 const next=new Date(last.getTime()+USERNAME_COOLDOWN_DAYS*DAY_MS);
 const remaining=next.getTime()-Number(now);
 return {last,next,days:Math.max(0,Math.ceil(remaining/DAY_MS)),locked:remaining>0};
}
export function usernameDate(date,zone){
 return date?.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short',...(zone?{timeZone:zone}:{})});
}
