import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activityDescription,inboxTimestamp,requestStatus} from '../src/inbox-format.js';

test('request activity is shown from each participant perspective',()=>{
 const event={event_type:'request',other_name:'Alex'};
 assert.equal(activityDescription({...event,is_requester:true}).detail,'You sent a friend request to Alex.');
 assert.equal(activityDescription({...event,is_requester:false}).detail,'Alex sent you a friend request.');
});
test('acceptance and invite consent show who acted, without guessing unknown actors',()=>{
 for(const event_type of ['accepted','invite_accepted']){
  const e={event_type,other_name:'Alex'};
  assert.match(activityDescription({...e,actor_is_you:true}).detail,/You accepted Alex/);
  assert.match(activityDescription({...e,actor_is_you:false}).detail,/Alex accepted your/);
  assert.equal(activityDescription({...e,actor_is_you:null}).detail,'You and Alex became friends.');
 }
});
test('legacy relationship does not claim an exact acceptance timestamp',()=>{
 assert.match(activityDescription({event_type:'legacy_friend',other_name:'Alex'}).detail,/exact acceptance time was not recorded/);
});
test('timestamps follow chosen time zone and unknown timestamps are labeled',()=>{
 const stamp='2026-12-31T23:45:00Z';
 assert.match(inboxTimestamp(stamp,'Asia/Tokyo'),/Jan 1, 2027/);
 assert.match(inboxTimestamp(stamp,'America/Denver'),/Dec 31, 2026/);
 assert.equal(inboxTimestamp(null,'UTC'),'Time not recorded');
 assert.equal(requestStatus('open'),'Awaiting reply');
});
