import React,{useState,useEffect,useRef} from 'react';
import {recognizeResult} from './result-format';
const RETURN_KEY='dgc-game-return-v1';
function mobileDevice(){
 return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}

export function readGameReturn(){try{return JSON.parse(sessionStorage.getItem(RETURN_KEY))}catch{return null}}
export function clearGameReturn(){try{sessionStorage.removeItem(RETURN_KEY)}catch{}}
export default function GameWorkspace({game,initialScore='',initialMode='play',initialDate,today,onClose,onSave,heading,canShare=false,visibilityFor=()=>null}){
 const [mode,setMode]=useState(initialMode),[score,setScore]=useState(initialScore),[date,setDate]=useState(initialDate||today),[status,setStatus]=useState(null),[parsed,setParsed]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null),[error,setError]=useState(''),[manual,setManual]=useState(false),[saving,setSaving]=useState(false);
 const [linkStatus,setLinkStatus]=useState('');
 const hostname=new URL(game.url).hostname;
 const browserFirst=mobileDevice()&&(hostname==='linkedin.com'||hostname.endsWith('.linkedin.com'));
 const [showScore,setShowScore]=useState(()=>canShare&&visibilityFor(initialDate||today)==='profile');
 const abort=useRef(null),box=useRef(null),input=useRef(null),gameLink=useRef(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;abort.current?.abort()}},[]);
 function changeMode(next){setMode(next);box.current?.scrollTo(0,0)}
 useEffect(()=>{const resume=()=>{const r=readGameReturn();if(r?.id===game.id){clearGameReturn();setScore(r.score||'');setDate(r.date||today);changeMode('record')}};window.addEventListener('pageshow',resume);return()=>window.removeEventListener('pageshow',resume)},[game.id,today]);
 function rememberReturn(){try{sessionStorage.setItem(RETURN_KEY,JSON.stringify({id:game.id,score,date,at:Date.now()}))}catch{}}
 function launch(){rememberReturn();changeMode('record');location.assign(game.url)}
 async function copyGameLink(){
  rememberReturn();
  try{
    if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(game.url);
    setLinkStatus('Copied! Paste the link into your browser’s address bar, then return here to record your score.');
  }catch{
    gameLink.current?.focus();gameLink.current?.select();
    setLinkStatus('Select and copy the official link below, then paste it into your browser’s address bar.');
  }
 }

 function check(raw,confidence){const match=recognizeResult(game.id,raw);setParsed(confidence!=null&&confidence<55?null:match);setStatus(match&&(confidence==null||confidence>=55)?'matched':'failed');setManual(false)}
 function update(raw){setScore(raw.slice(0,2000));setParsed(null);setStatus(null);setManual(false);setError('')}
 async function scan(file){
  if(busy||!file)return;const controller=new AbortController();abort.current=controller;setBusy(true);setProgress(null);setStatus(null);setParsed(null);setManual(false);setError('');
  try{const {readScreenshot}=await import('./ocr');const r=await readScreenshot(file,setProgress,controller.signal);if(!mounted.current||controller.signal.aborted)return;const raw=r.text.trim().slice(0,2000);setScore(raw);check(raw,r.confidence)}
  catch(e){if(mounted.current&&!controller.signal.aborted){setError(e.message||'Unable to read screenshot.');setStatus('failed')}}
  finally{if(mounted.current){setBusy(false);setProgress(null)}}
 }
 async function paste(){try{const raw=await navigator.clipboard.readText();update(raw);check(raw)}catch{input.current?.focus();setError('Use your device’s Paste command inside the text field.')} }
 async function submit(e){e.preventDefault();if(!score.trim()||(!parsed&&!manual)||busy||saving)return;setSaving(true);setError('');try{const value=parsed?parsed.text:'Self-reported (unvalidated)\n'+score.replace(/^Self-reported \(unvalidated\)\n/,'').slice(0,1950);const err=await onSave(value,date,canShare&&showScore?'profile':'private');if(err)setError(err)}catch(e){setError(e.message||'Could not save result. Try again.')}finally{if(mounted.current)setSaving(false)}}
 return <div className="modal-backdrop" onClick={()=>{if(!saving)onClose()}}><section ref={box} className="modal game-modal game-workspace" role="dialog" aria-modal="true" aria-label={game.name} onClick={e=>e.stopPropagation()}>
  <div className="workspace-top"><button className="close" onClick={onClose} disabled={saving} aria-label="Close game">×</button>{heading}<nav className="workspace-tabs" aria-label="Game workspace"><button className={mode==='play'?'current':''} onClick={()=>changeMode('play')}>Play Game</button><button className={mode==='record'?'current':''} onClick={()=>changeMode('record')}>Record Score</button></nav></div>
  <div hidden={mode!=='play'} className="play-pane">
   {game.embed?<><iframe title={game.name} src={game.url} allow="clipboard-write" referrerPolicy="strict-origin-when-cross-origin"/><div className="workspace-actions"><button className="primary" onClick={()=>changeMode('record')}>Record Score</button><button className="outline" onClick={launch}>Game Not Loading?</button></div></>:<div className="embed-note external-game"><div className="external-heading"><span className="browser-symbol" aria-hidden="true">◎</span><div><h3>{browserFirst?'Play in Your Browser':'Play on the Original Site'}</h3><p>{browserFirst?'LinkedIn may open its app when you tap a game link. Use the browser option below to stay on the web.':'Open the official game, then return here to record your score.'}</p></div></div>
   {browserFirst&&<ol className="browser-steps"><li>Tap <strong>Copy Game Link</strong>.</li><li>Paste it directly into your browser’s address bar and play.</li><li>Press Back, or return to this tab, to record your score.</li></ol>}
   <div className="external-actions">{browserFirst?<><button className="primary" onClick={copyGameLink}>Copy Game Link</button><button className="outline" onClick={launch}>Open LinkedIn (May Open App)</button></>:<><button className="primary" onClick={launch}>Open {game.name}</button><button className="outline" onClick={copyGameLink}>Copy Game Link</button></>}</div>
   <label className="official-link-label">Official game link<input ref={gameLink} className="official-link" aria-label="Official game link" type="url" value={game.url} readOnly onFocus={e=>e.target.select()}/></label>
   {linkStatus&&<p className="link-status" role="status">{linkStatus}</p>}
   <p className="muted">{browserFirst?'Your score panel is ready when you come back. If you open a separate tab, return here and tap Record Score.':'If your phone opens the game’s app, copy the link and paste it directly into your browser’s address bar.'}</p>
   <button className="outline already-played" onClick={()=>changeMode('record')}>Already Played? Record Score</button>
  </div>}
  </div>
  <div hidden={mode!=='record'} className="record-pane">
   <form onSubmit={submit}>
    <label>Game date<input type="date" max={today} required value={date} onChange={e=>{setDate(e.target.value);setShowScore(canShare&&visibilityFor(e.target.value)==='profile')}}/></label>
    <div className="workspace-actions"><button className="outline" type="button" onClick={paste} disabled={busy}>Paste Score</button><label className="upload-score outline">Choose Screenshot<input type="file" accept="image/*" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';scan(f)}}/></label></div>
    <label>Share text or score<textarea ref={input} required maxLength={2000} disabled={busy} placeholder="Paste a game result, or paste an image from Windows Snipping Tool." value={score} onChange={e=>update(e.target.value)} onPaste={e=>{const file=[...e.clipboardData.items].find(i=>i.kind==='file'&&i.type.startsWith('image/'))?.getAsFile();if(file){e.preventDefault();scan(file)}}}/></label>
    {busy?<p role="status" className="validation-status">Reading screenshot on your device… {progress!=null?progress+'%':''}</p>:<button type="button" className="outline" disabled={!score.trim()} onClick={()=>check(score)}>Validate Score</button>}
    {status==='matched'&&<div role="status" className="validation-status matched"><strong>Result format recognized</strong><pre>{game.name} · {parsed?.text}</pre><small>Review the score and date before saving. This does not prove the score is genuine.</small></div>}
    {status==='failed'&&<div role="status" className="validation-status failed"><strong>Failed to validate</strong><p>Try a clearer screenshot with the game name and score, or paste the publisher's share text. You can still save an unvalidated self-reported result.</p></div>}
    {error&&<p role="alert" className="validation-status failed">{error}</p>}
    {!parsed&&score.trim()&&<label className="manual-check"><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/> Save as unvalidated self-reported score</label>}
    <p className="muted">Screenshot recognition runs on your device. Only the confirmed result is saved, not your image.</p>
    {canShare&&<label className="manual-check"><input type="checkbox" checked={showScore} onChange={e=>setShowScore(e.target.checked)}/> Display this score in Club Results</label>}{canShare&&<small className="muted">Displayed scores are visible to signed-in club members. Unchecked hides the score from Club Results; revoke any separate share links in My Results.</small>}<button className="primary" disabled={busy||saving||(!parsed&&!manual)||!score.trim()}>{saving?'Saving…':'Save Result'}</button>
   </form>
  </div>
 </section></div>
}
