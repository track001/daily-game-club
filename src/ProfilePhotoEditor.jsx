import React,{useEffect,useRef,useState} from 'react';
const filters=['Original','Black & white','Sepia','Warm','Cool','High contrast'];
const initial={zoom:1,x:0,y:0,flipX:false,flipY:false,invert:false,filter:'Original'};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function loadImage(file){
 return new Promise((resolve,reject)=>{
  const img=new Image(),url=typeof file==='string'?file:URL.createObjectURL(file);
  img.onload=()=>{if(typeof file!=='string')URL.revokeObjectURL(url);resolve(img)};
  img.onerror=()=>{if(typeof file!=='string')URL.revokeObjectURL(url);reject(new Error('This photo could not be opened. Try JPEG or PNG.'))};
  img.src=url;
 });
}
function render(canvas,img,edit){
 if(!canvas||!img)return;const ctx=canvas.getContext('2d',{willReadFrequently:true});const size=canvas.width;
 const scale=Math.max(size/img.naturalWidth,size/img.naturalHeight)*edit.zoom;
 const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
 const dx=edit.x*Math.max(0,(w-size)/2),dy=edit.y*Math.max(0,(h-size)/2);
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
 ctx.translate(size/2+dx,size/2+dy);ctx.scale(edit.flipX?-1:1,edit.flipY?-1:1);ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
 if(edit.filter==='Original'&&!edit.invert)return;
 const pixels=ctx.getImageData(0,0,size,size),d=pixels.data;
 for(let i=0;i<d.length;i+=4){
  let r=d[i],g=d[i+1],b=d[i+2];
  if(edit.filter==='Black & white'){r=g=b=.2126*r+.7152*g+.0722*b}
  else if(edit.filter==='Sepia'){[r,g,b]=[.393*r+.769*g+.189*b,.349*r+.686*g+.168*b,.272*r+.534*g+.131*b]}
  else if(edit.filter==='Warm'){r*=1.08;g*=1.02;b*=.89}
  else if(edit.filter==='Cool'){r*=.91;g*=1.01;b*=1.12}
  else if(edit.filter==='High contrast'){r=(r-128)*1.35+128;g=(g-128)*1.35+128;b=(b-128)*1.35+128}
  if(edit.invert){r=255-r;g=255-g;b=255-b}d[i]=r;d[i+1]=g;d[i+2]=b;
 }
 ctx.putImageData(pixels,0,0)
}
export default function ProfilePhotoEditor({value,onChange,onEditing}){
 const [img,setImg]=useState(null),[edit,setEdit]=useState(initial),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const canvas=useRef(null),drag=useRef(null),seq=useRef(0);
 useEffect(()=>{if(img)render(canvas.current,img,edit)},[img,edit]);
 useEffect(()=>()=>{seq.current++},[]);
 const field=(name,value)=>setEdit(e=>({...e,[name]:value}));
 async function open(file){const id=++seq.current;setError('');setLoading(true);onEditing(true);try{
  if(typeof file!=='string'&&(!file.type.startsWith('image/')||file.size>25*1024*1024))throw new Error('Choose an image under 25 MB.');
  const image=await loadImage(file);if(id!==seq.current)return;setEdit(initial);setImg(image);
 }catch(e){if(id===seq.current){setError(e.message);if(!img)onEditing(false)}}finally{if(id===seq.current)setLoading(false)}}
 function close(){seq.current++;setImg(null);setLoading(false);onEditing(false)}
 function apply(){try{render(canvas.current,img,edit);let quality=.88,url=canvas.current.toDataURL('image/jpeg',quality);while(url.length>275000&&quality>.24){quality-=.10;url=canvas.current.toDataURL('image/jpeg',quality)}if(url.length>275000)throw new Error('Photo is too large. Try a smaller image.');onChange(url);close()}catch(e){setError(e.message||'Could not crop photo.')}}
 function move(e){if(!drag.current)return;const r=canvas.current.getBoundingClientRect(),scale=Math.max(512/img.naturalWidth,512/img.naturalHeight)*edit.zoom,maxX=Math.max(0,(img.naturalWidth*scale-512)/2),maxY=Math.max(0,(img.naturalHeight*scale-512)/2);const dx=(e.clientX-drag.current.x)*512/r.width,dy=(e.clientY-drag.current.y)*512/r.height;setEdit(v=>({...v,x:maxX?clamp(drag.current.panX+dx/maxX,-1,1):0,y:maxY?clamp(drag.current.panY+dy/maxY,-1,1):0}))}
 return <div className="photo-editor"><strong>Profile photo (Private)</strong><div className="photo-tools"><div className="photo-avatar">{value?<img src={value} alt="Current profile photo"/>:<span aria-hidden="true">☺</span>}</div><div><label className="outline photo-upload">Choose Photo<input type="file" accept="image/*" aria-label="Choose from photo library or files" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)open(f)}}/></label>{value&&<button className="outline" type="button" onClick={()=>open(value)}>Edit Current Photo</button>}{value&&<button className="plain" type="button" onClick={()=>{close();onChange('')}}>Remove</button>}</div></div>
 <p className="muted">Choose from your phone’s photo library or files, or browse a folder on desktop.</p>{loading&&<p role="status">Opening photo…</p>}{error&&<p role="alert" className="validation-status failed">{error}</p>}
 {img&&<div className="crop-editor"><div className="crop-preview"><canvas aria-label="Square crop preview" ref={canvas} width={512} height={512} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,panX:edit.x,panY:edit.y}}} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}/><div className="crop-ring"/></div><p className="muted">Drag the photo to position it. The circle shows your avatar crop.</p>
 <label>Zoom <input type="range" aria-label="Zoom photo" min="1" max="4" step=".01" value={edit.zoom} onChange={e=>field('zoom',Number(e.target.value))}/></label>
 <div className="crop-position"><label>Horizontal <input type="range" aria-label="Horizontal crop position" min="-1" max="1" step=".01" value={edit.x} onChange={e=>field('x',Number(e.target.value))}/></label><label>Vertical <input type="range" aria-label="Vertical crop position" min="-1" max="1" step=".01" value={edit.y} onChange={e=>field('y',Number(e.target.value))}/></label></div>
 <div className="photo-transform">{[['flipX','Flip horizontal'],['flipY','Flip vertical'],['invert','Invert colors']].map(([key,label])=><button type="button" className={'outline '+(edit[key]?'active':'')} aria-pressed={edit[key]} key={key} onClick={()=>field(key,!edit[key])}>{label}</button>)}</div>
 <label>Filter<select aria-label="Photo filter" value={edit.filter} onChange={e=>field('filter',e.target.value)}>{filters.map(f=><option key={f}>{f}</option>)}</select></label>
 <div className="crop-actions"><button type="button" className="plain" onClick={()=>setEdit(initial)}>Reset</button><button type="button" className="outline" onClick={close}>Cancel</button><button type="button" className="primary" onClick={apply}>Apply Crop</button></div>
 </div>}
 </div>
}
