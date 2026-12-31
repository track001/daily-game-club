import React,{useState} from 'react';
import {sourceFor} from './games';
import {gameLaunchUrl} from './game-security';

// Always keep the publisher label visible, even when an external image fails.
export default function GameSource({game}){
 const source=sourceFor(game);
 const [failed,setFailed]=useState(false);
 const url=gameLaunchUrl(game);
 if(!url)return <span className="game-source" aria-label={source.name+' · Web play paused'}><span className="source-name">{source.name}</span></span>;
 return <a className="game-source" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Play ${game.name} on ${source.name} (opens in a new tab)`} title={`Play ${game.name} · ${source.creator?`Created by ${source.creator} · `:''}${source.name}`}>
  {source.logo&&!failed?<img className="source-logo" src={source.logo} alt="" onError={()=>setFailed(true)}/>:source.abbreviation?<span className="source-fallback" aria-hidden="true">{source.abbreviation}</span>:null}
  <span className="source-name">{source.name}</span>
 </a>
}
