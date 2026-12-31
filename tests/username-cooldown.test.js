import test from 'node:test';
import assert from 'node:assert/strict';
import {usernameCooldown,usernameDate} from '../src/username-cooldown.js';
test('username cooldown counts whole days remaining, unlocks at the exact 30-day boundary and does not fabricate legacy timestamps',()=>{
 const profile={username_changed_at:'2026-12-01T12:00:00Z'};
 const c=now=>usernameCooldown(profile,new Date(now));
 assert.equal(c('2026-12-01T12:00:00Z').days,30);
 assert.equal(c('2026-12-30T12:00:00Z').days,1);
 assert.equal(c('2026-12-31T11:59:59Z').days,1);
 assert.equal(c('2026-12-31T12:00:00Z').locked,false);
 assert.equal(c('2026-12-31T12:00:00Z').days,0);
 assert.equal(c('2026-12-30T12:00:00Z').next.toISOString(),'2026-12-31T12:00:00.000Z');
 assert.deepEqual(usernameCooldown({username_changed_at:null}),{last:null,next:null,days:0,locked:false});
 assert.equal(usernameCooldown({username_changed_at:'invalid'}).locked,false);
 assert.notEqual(usernameDate(new Date(profile.username_changed_at),'America/Denver'),usernameDate(new Date(profile.username_changed_at),'Asia/Tokyo'));
});
