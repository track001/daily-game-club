import {Buffer} from 'buffer';
import {approximateLocation} from './audit-geo';
globalThis.Buffer=Buffer;
let loading;
async function load(){
 if(!loading)loading=(async()=>{
  if(typeof DecompressionStream!=='function')throw Error('This browser cannot decompress the location database.');
  const response=await fetch(new URL('geo/dbip-city-lite.mmdb.gz',new URL(import.meta.env.BASE_URL,self.location.origin)));
  if(!response.ok||!response.body)throw Error('Location database could not be downloaded.');
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const {Reader}=await import('mmdb-lib');
  return new Reader(Buffer.from(bytes));
 })().catch(e=>{loading=null;throw e});
 return loading;
}
self.onmessage=async({data})=>{
 try{const reader=await load();const results=Object.fromEntries([...new Set(data.ips)].map(ip=>[ip,approximateLocation(reader,ip)]));self.postMessage({id:data.id,results,release:reader.metadata.buildEpoch.toISOString().slice(0,10)})}
 catch(e){self.postMessage({id:data.id,error:e.message||'Location lookup unavailable'})}
};
