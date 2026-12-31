import test from 'node:test';
import assert from 'node:assert/strict';
import {auditAction,auditPerson,auditSearch} from '../src/audit-format.js';
test('audit actions use understandable labels and retain an unknown fallback',()=>{
 assert.equal(auditAction('dgc_results insert').label,'Saved a game result');
 assert.equal(auditAction('dgc_profiles update').category,'Profile');
 assert.equal(auditAction('Game Club session observed').label,'Session observed');
 assert.equal(auditAction('unexpected').category,'Other');
});
test('audit filters include names, present and former usernames, actions, game and known network',()=>{
 const e={actor_name:'Former',username:'Current',email:'qa@example.invalid',session_ip:'192.0.2.12',event_type:'dgc_results insert',game_id:'framed',device:'iPhone',browser:'Safari'};
 const result=auditSearch(e,[{id:'framed',name:'Framed'}]);
 for(const part of ['former','current','qa@example.invalid','192.0.2.12','saved a game result','framed','iphone','safari'])assert.ok(result.includes(part),part);
 assert.equal(auditPerson({}),'Account without a profile');
 assert.equal(auditPerson(e),'Former');
});
