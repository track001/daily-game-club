export async function profilePhoto(file){
 if(!file?.type.startsWith('image/')||file.size>25*1024*1024)throw new Error('Choose an image under 25 MB.');
 const img=await createImageBitmap(file);
 try{const c=document.createElement('canvas');const ratio=Math.min(1,512/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);let quality=.85,url=c.toDataURL('image/jpeg',quality);while(url.length>275000&&quality>.2){quality-=.1;url=c.toDataURL('image/jpeg',quality)}if(url.length>275000)throw new Error('Image is too large. Choose a smaller photo.');return url}finally{img.close()}
}
