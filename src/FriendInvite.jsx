import React,{useEffect,useState} from 'react';
import QRCode from 'qrcode';
import {supabase} from './backend';
import {games} from './games';
import {UUID} from './friend-code';
export {UUID,parseInvite} from './friend-code';
export function PlayerCard({player,actions,compact=false}){
 if(!player)return null;
 return <article className={'player-preview '+(compact?'compact':'')}>
 <div className="player-top"><span className="player-avatar">{/^data:image\/(jpeg|png|webp);base64,/i.test(player.avatar||'')?<img src={player.avatar} alt=""/>:player.name?.[0]?.toUpperCase()||'?'}</span><div><h3>{player.name}</h3><small>{player.status==='self'?'Your profile':player.status==='accepted'?'Friends':player.status==='incoming'?'Sent you a request':player.status==='outgoing'?'Request pending':'Private profile'}</small></div></div>
 <div className="player-counts">{player.friend_count!=null&&<span><strong>{player.friend_count}</strong> {player.friend_count===1?'friend':'friends'}</span>}{Array.isArray(player.mutuals)&&<span><strong>{player.mutuals.length}</strong> mutual{player.mutuals.length===1?'':'s'}</span>}</div>
 {player.mutuals?.length>0&&<p className="mutual-names">Mutual friends: {player.mutuals.map(p=>p.name).join(', ')}</p>}
 <div className="player-games"><h4>On the daily shelf</h4>{player.games===null?<p className="muted">Game shelf is private.</p>:player.games?.length?<div className="game-pills">{player.games.map(id=>games.find(g=>g.id===id)).filter(Boolean).map(g=><span key={g.id} style={{'--game-color':g.color}}>{g.icon&&<img src={g.icon} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>}{g.name}</span>)}</div>:<p className="muted">No games added yet.</p>}</div>
 {Array.isArray(player.friends)?<details className="profile-friend-list"><summary>Friends ({player.friends.length})</summary>{player.friends.length?<ul>{player.friends.map(p=><li key={p.id}>{p.name}</li>)}</ul>:<p className="muted">No friends yet.</p>}</details>:<p className="profile-lock">🔒 Scores and full friends list are private until you’re friends.</p>}
 {actions&&<div className="player-actions">{actions}</div>}
 </article>
}
export function InviteMethods({code,shortCode,onRotate,name}){
 const [qr,setQr]=useState(''),[notice,setNotice]=useState('');
 const link=code?new URL(import.meta.env.BASE_URL+'?friend='+code,location.origin).href:'';
 const formatted=shortCode?.match(/.{1,4}/g)?.join(' - ')||'';
 useEffect(()=>{let live=true;setQr('');if(link)QRCode.toDataURL(link,{width:250,margin:4,errorCorrectionLevel:'M',color:{dark:'#152820',light:'#fdf8e9'}}).then(data=>{if(live)setQr(data)}).catch(()=>{if(live)setQr('')});return()=>{live=false}},[link]);
 const copy=async(value,label)=>{try{await navigator.clipboard.writeText(value);setNotice(label+' copied.')}catch{setNotice('Select and copy '+label.toLowerCase()+' below.')}};
 async function share(){try{if(navigator.share){await navigator.share({title:'Daily Game Club',text:'Add '+(name||'me')+' as a friend on Daily Game Club!',url:link});return}}catch(e){if(e.name==='AbortError')return}await copy(link,'Invite link')}
 if(!code)return null;
 return <section className="invite-methods"><h3>Invite a friend</h3><p>Anyone with your personal invite can accept it and become your friend.</p><div className="invite-qr-row">{qr&&<img className="invite-qr" src={qr} width="146" height="146" alt="Scan this QR code to open your friend invitation"/>}<div><strong>Scan QR Code</strong><p>Ask a friend to scan with their phone camera, then accept your invitation.</p></div></div><div className="invite-button-row"><button className="primary" onClick={share}>Share Invite Link</button><button className="outline" onClick={()=>copy(link,'Invite link')}>Copy Link</button></div><details><summary>Show invite link</summary><input aria-label="Your friend invite link" value={link} readOnly onFocus={e=>e.target.select()}/></details>{formatted&&<div className="invite-text-code"><small>Friend code</small><strong>{formatted}</strong><button className="outline" onClick={()=>copy(shortCode,'Friend code')}>Copy Code</button></div>}{notice&&<p role="status" className="muted">{notice}</p>}<details className="invite-settings"><summary>Invite settings</summary><p>Invite codes are tied to your account, not your email or username.</p><button className="outline" onClick={()=>{if(confirm('Reset both invite codes? Old links and QR codes will stop working. Existing friends remain.'))onRotate()}}>Reset Invite Codes</button></details></section>
}
export function GuestInvite({code,onSignIn,onCancel,authReady,signingIn}){
 const [player,setPlayer]=useState(null),[loaded,setLoaded]=useState(false);
 useEffect(()=>{let live=true;if(!UUID.test(code)){setLoaded(true);return}supabase.rpc('dgc_player_profile',{p_target:null,p_code:code}).then(({data})=>{if(live){setPlayer(data);setLoaded(true)}});return()=>{live=false}},[code]);
 return <main className="invite-landing"><section className="invite-hero"><h1>{player?'You’re invited!':'Friend invitation'}</h1>{!loaded?<p>Finding your friend…</p>:player?<><p>{player.name} invited you to Daily Game Club.</p><PlayerCard player={player}/><button className="primary" disabled={!authReady||signingIn} onClick={onSignIn}>{signingIn?'Connecting…':'Accept Invite & Sign In'}</button><p className="muted">Sign in and choose a username if you’re new. You’ll become friends right away, without another request.</p></>:<p>This invitation is invalid or has been reset.</p>}<button className="outline" onClick={onCancel}>Browse Game Club</button></section></main>
}
