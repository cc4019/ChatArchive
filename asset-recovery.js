'use strict';
// Extension-origin fetch for CDN resources already discovered in the selected branch.
// No bearer headers, cookies, arbitrary hosts, telemetry or persistent storage.
async function recoverCdnAssets(snapshot,onProgress=()=>{},check=()=>{}) {
 const allowed=u=>u.protocol==='https:'&&!u.username&&!u.password&&(/(^|\.)(oaiusercontent\.com|oaistatic\.com)$/.test(u.hostname)||['images.openai.com','cdn.openai.com'].includes(u.hostname));
 const jobs=(snapshot.messages||[]).flatMap(m=>[...(m.assets||[]),...(m.inlineAssets||[])]).filter(a=>!a.data&&a.pendingUrls?.length);
 const failures=snapshot.imageRecovery||(snapshot.imageRecovery={});
 const record=k=>{failures[k]=(failures[k]||0)+1;};
 const cache=new Map();let next=0,done=0,bytes=0;const deadline=Date.now()+30000;
 async function read(url){
  let u;try{u=new URL(url);}catch{return null;}if(!allowed(u)){record('CDN host not permitted');return null;}
  const remaining=Math.min(6000,deadline-Date.now());if(remaining<=0)return null;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),remaining);
  try{const res=await fetch(u.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:ctrl.signal});if(!res.ok){record('CDN HTTP '+res.status);return null;}
   if(res.url&&!allowed(new URL(res.url)))return null;
   const type=res.headers.get('content-type')||'';if(type&&!/^image\/(png|jpeg|webp|gif|bmp|avif)(?:;|$)/i.test(type)&&!/^application\/octet-stream(?:;|$)/i.test(type)){record('CDN unexpected response type');return null;}
   if(Number(res.headers.get('content-length'))>12000000){record('CDN size limit');return null;}const blob=await res.blob();if(!blob.size||blob.size>12000000)return null;
   const im=await createImageBitmap(blob);try{const scale=Math.min(1,2400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',.94);if(bytes+data.length>16000000){record('CDN export budget');return null;}bytes+=data.length;return data;}finally{im.close();}
  }catch(e){record(e?.name==='AbortError'?'CDN timeout':'CDN fetch or decode failed');return null;}finally{clearTimeout(timer);}
 }
 await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{while(next<jobs.length&&Date.now()<deadline){check();const a=jobs[next++];for(const u of a.pendingUrls){if(!cache.has(u))cache.set(u,read(u));const data=await cache.get(u);if(data){a.data=data;break;}}done++;onProgress(done,jobs.length);}}));
 // Signed URLs are temporary job data. Do not include them in reports or output documents.
 for(const m of snapshot.messages||[])for(const a of [...(m.assets||[]),...(m.inlineAssets||[])]){delete a.pendingUrls;delete a.urls;}
 return {attempted:done,recovered:jobs.filter(a=>a.data).length};
}
