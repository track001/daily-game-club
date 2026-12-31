import test from 'node:test';
import assert from 'node:assert/strict';
import {saveInviteHandoff,readInviteHandoff,clearInviteHandoff,INVITE_MAX_AGE,INVITE_HANDOFF_KEY} from '../src/invite-handoff.js';
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}};
const token='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
test('OAuth invite handoff survives new same-origin tab but only on callback after explicit consent',()=>{
 const session=store(),local=store(),now=1000000;
 assert.equal(readInviteHandoff({session,local,callback:true,now}),null);
 assert.equal(saveInviteHandoff(token,{session,local,now}),true);
 assert.equal(readInviteHandoff({session,local,now}),token);
 assert.equal(readInviteHandoff({session:store(),local,now}),null);
 assert.equal(readInviteHandoff({session:store(),local,callback:true,now}),token);
 assert.equal(readInviteHandoff({session:store(),local,callback:true,friend:other,now}),null);
 assert.equal(readInviteHandoff({session,local,now:now+INVITE_MAX_AGE+1}),null);
 clearInviteHandoff({session,local,token});
 assert.equal(readInviteHandoff({session:store(),local,callback:true,now}),null);
 assert.equal(session.getItem('dgc-accepting-invite'),null);
});
test('old callback cleanup cannot remove a newer tab’s invite; invalid QR token never persists',()=>{
 const session=store(),local=store(),now=1000000;
 saveInviteHandoff(token,{session,local,now});
 saveInviteHandoff(other,{session:store(),local,now});
 clearInviteHandoff({session,local,token});
 assert.equal(JSON.parse(local.getItem(INVITE_HANDOFF_KEY)).token,other);
 assert.equal(saveInviteHandoff('not-an-invite',{session,local,now}),false);
});
