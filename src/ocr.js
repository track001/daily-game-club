export async function readScreenshot(file,onProgress,signal){
 if(!file||!file.type.startsWith('image/')||file.size>20*1024*1024)throw new Error('Choose a PNG, JPEG, or other readable image under 20 MB.');
 const image=await createImageBitmap(file);
 let canvas=document.createElement('canvas');
 try{
  const scale=Math.min(1,2400/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 } finally {image.close()}
 const {createWorker}=await import('tesseract.js');
 if(signal.aborted)throw new Error('Cancelled');
 const root=new URL(import.meta.env.BASE_URL+'ocr-v6/',location.origin).href;
 let worker,finished=false,timer,abort;
 const work=(async()=>{
  worker=await createWorker('eng',1,{workerPath:root+'worker.min.js',corePath:root+'core.wasm.js',langPath:root,workerBlobURL:false,logger:m=>{if(!finished)onProgress(m.status==='recognizing text'?Math.round(m.progress*100):null)}});
  if(finished){await worker.terminate();throw new Error('Cancelled')}
  const {data}=await worker.recognize(canvas);return {text:data.text,confidence:data.confidence};
 })();
 try{
  return await Promise.race([work,new Promise((_r,reject)=>{timer=setTimeout(()=>reject(new Error('Recognition timed out. Try a smaller screenshot.')),90000);abort=()=>reject(new Error('Cancelled'));signal.addEventListener('abort',abort,{once:true})})]);
 }finally{finished=true;clearTimeout(timer);signal.removeEventListener('abort',abort);if(worker)await worker.terminate().catch(()=>{});canvas.width=0;canvas.height=0}
}
