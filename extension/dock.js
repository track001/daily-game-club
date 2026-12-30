(function(root){
 'use strict';
 // Shadow DOM keeps publisher styles out of the small user-facing dock.
 let host,shadow;
 const core=root.DGC, queue=root.DGCQueue;
 function button(text,action,secondary=false){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=secondary?'secondary':'';b.addEventListener('click',action);return b}
 function hide(){if(host){host.remove();host=null;shadow=null}}
 function render(items,mode){
  if(!items.length){hide();return}
  if(!host){host=document.createElement('div');host.id='dgc-score-dock';host.style.cssText='position:fixed!important;bottom:max(14px,env(safe-area-inset-bottom))!important;right:12px!important;z-index:2147483647!important;width:min(340px,calc(100vw - 24px))!important;pointer-events:none!important;';shadow=host.attachShadow({mode:'open'});document.documentElement.append(host)}
  shadow.replaceChildren();
  const style=document.createElement('style');style.textContent='*{box-sizing:border-box}section{pointer-events:auto;background:#242c2a;color:#fff6dd;border:1px solid #b8c9a4;border-radius:17px;padding:14px;box-shadow:0 8px 28px #0006;font:14px/1.4 system-ui,sans-serif}header{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:8px}strong{font-size:15px}p{margin:4px 0 12px;color:#d5e1c9;font-size:12px}.row{display:flex;align-items:center;gap:7px;margin-top:7px;flex-wrap:wrap}.row span{flex:1 1 100%;font-size:13px}button{border:0;border-radius:8px;color:#243228;background:#d0ebad;padding:9px 12px;font:bold 13px system-ui;cursor:pointer;min-height:38px}button.secondary{background:#384842;color:#e4eedb;border:1px solid #5d7161}button:focus-visible{outline:3px solid #f7ce8e;outline-offset:2px}.close{min-height:30px;padding:4px 10px}';
  const section=document.createElement('section');section.setAttribute('aria-label','Game Club captured scores');
  const header=document.createElement('header'),heading=document.createElement('strong');heading.textContent=mode==='publisher'?'Score captured ✓':'Captured game results';const close=button('Hide',hide,true);close.classList.add('close');header.append(heading,close);section.append(header);
  const p=document.createElement('p');p.textContent=mode==='publisher'?'Kept on this device. Review now or return to Game Club later.':'Ready to review. Nothing has been saved to your account.';section.append(p);
  for(const item of items.slice(0,3)){
   const row=document.createElement('div');row.className='row';const text=document.createElement('span');text.textContent=core.TITLES[item.game]+' · '+item.raw.split('\n')[1];row.append(text);
   row.append(button('Review score',async()=>{try{await queue.reviewed(item)}catch{}location.assign(core.reviewUrl(item))}),button('Dismiss',async()=>{await queue.dismiss(item);row.remove();if(!section.querySelector('.row'))hide()},true));section.append(row)
  }
  shadow.append(style,section);
 }
 root.DGCDock=Object.freeze({render,hide});
})(globalThis);
