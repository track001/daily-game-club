import {activeZone} from './time-zone.js';

export const INBOX_PAGE_SIZE=25;
export function inboxTimestamp(value,zone){
 const date=new Date(value);
 if(!value||!Number.isFinite(date.getTime()))return 'Time not recorded';
 return new Intl.DateTimeFormat(undefined,{timeZone:activeZone(zone),year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(date);
}
export function activityDescription(event){
 const name=event.other_name||'Player';
 switch(event.event_type){
  case 'request':return event.is_requester?
   {title:'Friend request sent',detail:'You sent a friend request to '+name+'.',tone:'sent'}:
   {title:'Friend request received',detail:name+' sent you a friend request.',tone:'received'};
  case 'accepted':return {title:'Friend request accepted',detail:event.actor_is_you===true?'You accepted '+name+'’s friend request. You became friends.':event.actor_is_you===false?name+' accepted your friend request. You became friends.':'You and '+name+' became friends.',tone:'accepted'};
  case 'invite_accepted':return {title:'Invitation accepted',detail:event.actor_is_you===true?'You accepted '+name+'’s invitation. You became friends.':event.actor_is_you===false?name+' accepted your invitation. You became friends.':'You and '+name+' became friends.',tone:'accepted'};
  case 'legacy_friend':return {title:'Existing friendship',detail:'Friendship with '+name+'. Original record date shown; exact acceptance time was not recorded.',tone:'legacy'};
  default:return {title:'Friend activity',detail:'Activity with '+name+'.',tone:'legacy'};
 }
}
export function requestStatus(status){
 return ({open:'Awaiting reply',replied:'Replied',closed:'Closed'})[status]||'Submitted';
}
