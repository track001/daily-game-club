import React,{useState,useEffect,useRef} from 'react';
import {validateResult,expectedPuzzle,publisherToday,publisherZone,scoreHints,evidenceLabel} from './result-format';
import {gameLaunchUrl,gamePauseReason,gameFrameSandbox,officialAppStoreFor} from './game-security';
const RETURN_KEY='dgc-game-return-v1';
function appleMobile(){
 return /iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}

export function readGameReturn(){try{return JSON.parse(sessionStorage.getItem(RETURN_KEY))}catch{return null}}
export function clearGameReturn(){try{sessionStorage.removeItem(RETURN_KEY)}catch{}}
export default function GameWorkspace({game,initialScore='',existingResult='',initialMode='play',initialDate,initialSource='manual',today,onClose,onSave,heading,onBrowserHelp,onSecurityReport,canShare=false,visibilityFor=()=>null}){
 const puzzleToday=publisherToday(game.id,today);
 const [mode,setMode]=useState(initialMode),[score,setScore]=useState(initialScore),[date,setDate]=useState(initialDate||puzzleToday),[status,setStatus]=useState(null),[parsed,setParsed]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null),[error,setError]=useState(''),[source,setSource]=useState(initialSource),[confidence,setConfidence]=useState(null),[saving,setSaving]=useState(false);
 const [validationMessage,setValidationMessage]=useState('');
 const [linkStatus,setLinkStatus]=useState('');
 const url=gameLaunchUrl(game),appStore=officialAppStoreFor(game),hostname=url?new URL(url).hostname:'';
 const appleLinkedIn=appleMobile()&&(hostname==='linkedin.com'||hostname.endsWith('.linkedin.com'));
 const [visibility,setVisibility]=useState(()=>canShare&&['profile','friends'].includes(visibilityFor(initialDate||puzzleToday))?'friends':'private');
 const abort=useRef(null),box=useRef(null),input=useRef(null),gameLink=useRef(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;abort.current?.abort()}},[]);
 function changeMode(next){setMode(next);box.current?.scrollTo(0,0)}
 useEffect(()=>{const resume=()=>{const r=readGameReturn();if(r?.id===game.id){clearGameReturn();setScore(r.score||'');setDate(r.date||puzzleToday);setSource(r.source||'manual');setConfidence(null);setParsed(null);setStatus(null);changeMode('record')}};const visible=()=>{if(document.visibilityState==='visible')resume()};window.addEventListener('pageshow',resume);document.addEventListener('visibilitychange',visible);return()=>{window.removeEventListener('pageshow',resume);document.removeEventListener('visibilitychange',visible)}},[game.id,puzzleToday]);
 function rememberReturn(){try{sessionStorage.setItem(RETURN_KEY,JSON.stringify({id:game.id,score,date,source,at:Date.now()}))}catch{}}
 function launch(){if(!url&&!appStore)return;rememberReturn();changeMode('record')}
 async function copyGameLink(forSetup=false){
  if(!url)return;
  if(!forSetup)rememberReturn();
  try{
    if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);
    setLinkStatus(forSetup?'Copied! Paste into Notes to choose your browser once, or into the browser address bar to play now.':'Copied! Paste the link into your browser’s address bar, then return here to record your score.');
  }catch{
    gameLink.current?.focus();gameLink.current?.select();
    setLinkStatus(forSetup?'Select and copy the official link below to use in Notes or your browser.':'Select and copy the official link below, then paste it into your browser’s address bar.');
  }
 }

 function check(raw,kind=source,quality=confidence,selectedDate=date){const result=validateResult(game.id,raw,selectedDate,{source:kind,confidence:quality});setParsed(result.ok?result.result:null);setStatus(result.ok?'matched':'failed');setValidationMessage(result.ok?'':result.message);setError('');return result}
 function update(raw,kind='manual',quality=null,validate=false){const value=raw.slice(0,4000);setScore(value);setSource(kind);setConfidence(quality);setParsed(null);setStatus(null);setError('');setValidationMessage('');if(validate)check(value,kind,quality)}
 useEffect(()=>{if(initialScore&&initialSource==='import')check(initialScore,'import',null,initialDate||puzzleToday)},[]);
 async function scan(file){
  if(busy||!file)return;const controller=new AbortController();abort.current=controller;setBusy(true);setProgress(null);setStatus(null);setParsed(null);setError('');setScore('');setSource('screenshot');setConfidence(null);setValidationMessage('');
  try{const {readScreenshot}=await import('./ocr');const r=await readScreenshot(file,setProgress,controller.signal);if(!mounted.current||controller.signal.aborted)return;update(r.text.trim(),'screenshot',r.confidence,true)}
  catch(e){if(mounted.current&&!controller.signal.aborted){setError(e.message||'Unable to read screenshot.');setStatus('failed')}}
  finally{if(mounted.current){setBusy(false);setProgress(null)}}
 }
 async function paste(){try{
  if(navigator.clipboard?.read){const items=await navigator.clipboard.read();for(const item of items){const type=item.types.find(t=>t.startsWith('image/'));if(type){await scan(await item.getType(type));return}}for(const item of items){if(item.types.includes('text/plain')){const raw=await (await item.getType('text/plain')).text();update(raw,'paste',null,true);return}}}
  const raw=await navigator.clipboard.readText();update(raw,'paste',null,true)
 }catch{input.current?.focus();setError('Use your device’s Paste command in the field for text, or Choose Screenshot for a photo.')} }
 async function submit(e){e.preventDefault();if(!date||!score.trim()||!parsed||busy||saving)return;const fresh=validateResult(game.id,score,date,{source,confidence});if(!fresh.ok){check(score);return}setSaving(true);setError('');try{const err=await onSave(fresh.result.text,date,canShare?visibility:'private');if(err)setError(err);else clearGameReturn()}catch(e){setError(e.message||'Could not save result. Try again.')}finally{if(mounted.current)setSaving(false)}}
 return <div className="modal-backdrop" onClick={()=>{if(!saving)onClose()}}><section ref={box} className="modal game-modal game-workspace" role="dialog" aria-modal="true" aria-label={game.name} onClick={e=>e.stopPropagation()}>
  <div className="workspace-top"><button className="close" onClick={onClose} disabled={saving} aria-label="Close game">×</button>{heading}<nav className="workspace-tabs" aria-label="Game workspace"><button className={mode==='play'?'current':''} onClick={()=>changeMode('play')}>Play Game</button><button className={mode==='record'?'current':''} onClick={()=>changeMode('record')}>Record Score</button></nav></div>
  <div hidden={mode!=='play'} className="play-pane">
   {!url?<div className="security-alert" role="status"><h3>Web Play Paused</h3><p>{gamePauseReason(game)}</p>{appStore&&<><h3>Play Worldle on iPhone or iPad</h3><p>Use the official Teuteuf Games app instead of the affected website. It is free to download; ads or purchases may be offered. If you already have it installed, open it from your Home Screen. Return here to paste your final score or upload a screenshot.</p><a className="primary official-app-link" href={appStore} target="_blank" rel="noopener noreferrer" onClick={launch}>Open Official App Store Listing</a><p className="muted">App Store distribution is a separate route, not a guarantee about advertising inside the app.</p></>}<button className={appStore?'outline':'primary'} onClick={()=>changeMode('record')}>Record Existing Result</button></div>:game.embed?<><iframe title={game.name} src={url} sandbox={gameFrameSandbox} allow="clipboard-write" referrerPolicy="no-referrer"/><div className="workspace-actions"><button className="primary" onClick={()=>changeMode('record')}>Record Score</button><a className="outline" href={url} target="_blank" rel="noopener noreferrer" onClick={launch}>Game Not Loading?</a></div></>:<div className="embed-note external-game"><div className="external-heading"><span className="browser-symbol" aria-hidden="true">◎</span><div><h3>Play on the Original Site</h3><p>Open {game.name} in a separate tab, then return to Game Club to record your score.</p></div></div>
   <div className="external-actions"><a className="primary game-launch-link" href={url} target="_blank" rel="noopener noreferrer" onClick={launch} onContextMenu={rememberReturn}>Play {game.name} <span aria-hidden="true">↗</span></a>{!appleLinkedIn&&<button className="outline" onClick={()=>copyGameLink()}>Copy Game Link</button>}</div>
   {appleLinkedIn?<><button className="outline browser-help-link" onClick={onBrowserHelp}>Prefer Safari? 30-second setup</button><button className="plain link-copy-fallback" onClick={()=>copyGameLink()}>Copy Game Link</button><label className="official-link-label">Official game link<input ref={gameLink} className="official-link" aria-label="Official game link" type="url" value={url} readOnly onFocus={e=>e.target.select()}/></label>{linkStatus&&<p className="link-status" role="status">{linkStatus}</p>}</>:<><label className="official-link-label">Official game link<input ref={gameLink} className="official-link" aria-label="Official game link" type="url" value={url} readOnly onFocus={e=>e.target.select()}/></label>{linkStatus&&<p className="link-status" role="status">{linkStatus}</p>}<p className="muted">If your phone opens the game's app, copy the link and paste it directly into your browser's address bar.</p></>}
   <p className="publisher-safety"><strong>External website:</strong> {hostname}. If you see an unexpected redirect, virus warning, or download prompt, close that tab without interacting. Game Club cannot control ads on other sites.</p><p className="muted">Your score panel will be ready when you return to Game Club.</p>
   <button className="outline already-played" onClick={()=>changeMode('record')}>Already Played? Record Score</button>
  </div>}
  </div>
  <div hidden={mode!=='record'} className="record-pane">
   <form onSubmit={submit}>
    <div className="score-instructions"><strong>Record your final result</strong><p>{scoreHints[game.id]}</p></div>
    <label>Puzzle date<input type="date" max={puzzleToday} required value={date} onChange={e=>{const d=e.target.value;setDate(d);setVisibility(canShare&&['profile','friends'].includes(visibilityFor(d))?'friends':'private');if(status&&score.trim())check(score,source,confidence,d);else{setParsed(null);setStatus(null)}}}/></label>
    {expectedPuzzle(game.id,date)!=null&&<small className="expected-puzzle">Expected puzzle #{expectedPuzzle(game.id,date)} for {date}{publisherZone(game.id)?' · '+publisherZone(game.id).replaceAll('_',' '):''}</small>}
    {existingResult&&date===puzzleToday&&<details className="score-instructions"><summary>Previously saved result</summary><pre>{existingResult}</pre><p className="muted">Paste a new final result only if you need to replace this score.</p></details>}
    <div className="workspace-actions"><button className="primary" type="button" onClick={paste} disabled={busy}>Paste Result or Screenshot</button><label className="upload-score outline">Choose Screenshot<input type="file" accept="image/*" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';scan(f)}}/></label></div>
    {game.id==='geoguessr'&&<label>Or enter your finished total (self-reported)<input aria-label="GeoGuessr final points" type="number" min="0" max="25000" step="1" inputMode="numeric" placeholder="0–25,000" onChange={e=>{const n=e.target.value;update(n===''?'':'GeoGuessr Daily Challenge '+date+'\nFinal score: '+n+'/25,000','manual',null,true)}}/></label>}
    <label>Share text or final score<textarea ref={input} required maxLength={4000} disabled={busy||saving} placeholder="Paste the game’s Share Result text here. You can also paste an image from your clipboard." value={score} onChange={e=>update(e.target.value)} onPaste={e=>{const file=[...e.clipboardData.items].find(i=>i.kind==='file'&&i.type.startsWith('image/'))?.getAsFile();if(file){e.preventDefault();scan(file);return}const raw=e.clipboardData.getData('text/plain');if(raw){e.preventDefault();update(raw,'paste',null,true)}}}/></label>
    {busy?<p role="status" className="validation-status">Reading screenshot on your device… {progress!=null?progress+'%':''}</p>:<button type="button" className="outline" disabled={!score.trim()} onClick={()=>check(score)}>Check Result</button>}
    {status==='matched'&&<div role="status" className="validation-status matched"><strong>{parsed?.dateChecked?'Result format and puzzle date matched':'Result format recognized'}</strong><p className="evidence-badge">{evidenceLabel[source]}</p><pre>{parsed?.summary}{parsed?.puzzle!=null?' · Puzzle #'+parsed.puzzle:''}{parsed?.details?.length?'\n'+parsed.details.join(' · '):''}</pre><small>{parsed?.calendarChecked?'The number matches the expected daily calendar.':parsed?.dateChecked?'The printed date matches the selected date.':'The publisher date could not be independently matched.'} This is not proof of the player’s identity or score authenticity.</small></div>}
    {status==='failed'&&<div role="status" className="validation-status failed"><strong>Result not accepted</strong><p>{validationMessage||'Choose a clear screenshot of the game’s final results panel, or paste the original share text.'}</p><small>Only completed or explicitly failed results can be saved. A puzzle board or standalone answer is not enough.</small></div>}
    {error&&<p role="alert" className="validation-status failed">{error}</p>}
    <p className="muted">Screenshot recognition runs on your device. Only the interpreted score and evidence label are saved, not your image or puzzle answers.</p>
    {canShare&&<label>Who can see this score?<select aria-label="Score visibility" value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="private">Only me</option><option value="friends">Accepted friends</option></select></label>}{canShare&&<small className="muted">Private by default. Existing share links are separate and can be revoked in My Results.</small>}<button className="primary" disabled={busy||saving||!parsed||!score.trim()}>{saving?'Saving…':'Save Result'}</button>
   </form>
  </div>
  <div className="security-report-row"><button className="plain" type="button" onClick={()=>onSecurityReport?.(game)}>Report suspicious redirect or ad</button></div>
 </section></div>
}
