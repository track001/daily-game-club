import {UUID} from './friend-code.js';
export const INVITE_HANDOFF_KEY='dgc-invite-oauth-v1';
export const INVITE_MAX_AGE=15*60*1000;
// Only an explicit accept click creates a handoff. Fallback storage is read
// only on an OAuth callback so a normal visit cannot silently accept invites.
export function saveInviteHandoff(token,{session,local,now=Date.now()}){
 if(!UUID.test(token||''))return false;
 const record=JSON.stringify({token,expires:now+INVITE_MAX_AGE});
 try{session.setItem(INVITE_HANDOFF_KEY,record);session.setItem('dgc-awaiting-invite',token);session.setItem('dgc-accepting-invite',token)}catch{}
 try{local.setItem(INVITE_HANDOFF_KEY,record)}catch{}
 return true;
}
export function readInviteHandoff({session,local,callback=false,friend=null,now=Date.now()}){
 const parse=storage=>{try{const r=JSON.parse(storage?.getItem(INVITE_HANDOFF_KEY));return UUID.test(r?.token||'')&&Number.isFinite(r.expires)&&r.expires>=now?r.token:null}catch{return null}};
 let token=parse(session);
 if(!token&&callback)token=parse(local);
 // Preserve previously started same-tab invites during the rollout, but never
 // let consent for an older invite silently apply to a different QR link.
 if(!token)try{if(!session.getItem(INVITE_HANDOFF_KEY)){const old=session.getItem('dgc-accepting-invite');if(UUID.test(old||''))token=old}}catch{}
 return token&&(!friend||friend.toLowerCase()===token.toLowerCase())?token:null;
}
export function clearInviteHandoff({session,local,token}){
 try{session.removeItem(INVITE_HANDOFF_KEY);session.removeItem('dgc-accepting-invite');session.removeItem('dgc-awaiting-invite')}catch{}
 // Avoid deleting a newer invite started in another Safari tab.
 try{const r=JSON.parse(local.getItem(INVITE_HANDOFF_KEY));if(!token||r?.token===token)local.removeItem(INVITE_HANDOFF_KEY)}catch{}
}
