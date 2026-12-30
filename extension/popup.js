(function(){
 'use strict';
 const core=globalThis.DGC,queue=globalThis.DGCQueue,results=document.getElementById('results');
 async function render(){try{
  const items=(await queue.list()).filter(x=>!x.dismissed);results.replaceChildren();
  if(!items.length){const p=document.createElement('p');p.textContent='No captured scores yet. Finish a daily LinkedIn game in Safari or your extension-enabled browser.';results.append(p);return}
  for(const item of items){
   const art=document.createElement('article'),title=document.createElement('strong'),summary=document.createElement('pre'),row=document.createElement('div');title.textContent=core.TITLES[item.game]+' · '+item.date+(item.reviewed?' · Reviewed':'');summary.textContent=item.raw;row.className='row';
   const review=document.createElement('a');review.textContent='Review score';review.href=core.reviewUrl(item);review.target='_blank';review.rel='noopener';review.addEventListener('click',()=>queue.reviewed(item).catch(()=>{}));
   const dismiss=document.createElement('button');dismiss.className='secondary';dismiss.textContent='Dismiss';dismiss.addEventListener('click',async()=>{await queue.dismiss(item);render()});
   row.append(review,dismiss);art.append(title,summary,row);results.append(art)
  }
 }catch{results.textContent='Local score storage is unavailable. Check your browser extension settings.'}}
 queue.listen(render);render();
})();
