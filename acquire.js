// Explicit user-initiated retrieval of the current conversation only.
// No interception, persistent tokens, third-party requests, or scrolling.
async function acquireConversation(expectedId, includeImages=true) {
 const id=location.pathname.match(/\/c\/([^/]+)\/?$/)?.[1];
 if(!id || id!==expectedId || !/^[A-Za-z0-9_-]{4,100}$/.test(id) || !['https://chatgpt.com','https://chat.openai.com'].includes(location.origin)) return {ok:false,error:'Open the original conversation and retry.'};
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),18000);
 const get=async(path,headers={})=>fetch(location.origin+path,{credentials:'include',headers,signal:controller.signal,cache:'no-store',redirect:'error'});
 function parse(obj){
  if(!obj || ![obj.conversation_id,obj.id].includes(id) || !obj.mapping || typeof obj.current_node!=='string')return null;
  const map=obj.mapping,seen=new Set(),messages=[];let key=obj.current_node,unsupported=0;
  const report={hidden:0,nonDisplay:0,empty:0,fallbackAvailable:0,imageReferences:0,unpositionedImages:0};
  const fileId=value=>{if(typeof value!=='string')return null;const str=value.trim();return str.match(/(?:^|[\/:?=&])(file[_-][A-Za-z0-9_-]+)(?=$|[/?&#])/)?.[1]||(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(str)?str:null)||str.match(/^(?:sediment|file-service):\/\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i)?.[1]||null;};
  const imageUrl=value=>{if(typeof value!=='string')return null;try{const u=new URL(value,location.origin);return u.protocol==='https:'&&!u.username&&!u.password&&(u.origin===location.origin&&/^\/backend-api\/(?:estuary\/content|files\/|sandbox\/)/.test(u.pathname)||/(^|\.)(oaiusercontent\.com|oaistatic\.com|images\.openai\.com|cdn\.openai\.com|blob\.core\.windows\.net)$/.test(u.hostname))?u.href:null;}catch{return null;}};
  const nonDisplay=new Set(['thoughts','reasoning','developer_content','model_editable_context','execution_output','code','tool_call','tool_result','system','computer_initialize_state','tether_browsing_display']);
  while(key!==null){
   if(typeof key!=='string'||seen.has(key)||!Object.hasOwn(map,key))return null;
   seen.add(key);const node=map[key];if(!node||!Object.hasOwn(node,'parent'))return null;key=node.parent;const m=node.message;
   if(!m)continue;
   const meta=m.metadata||{},content=m.content||{},role=m.author?.role,kind=content.content_type||'';
   if(meta.is_visually_hidden_from_conversation===true||meta.is_redacted===true){report.hidden++;continue;}
   if(!['user','assistant','tool'].includes(role)||m.channel==='analysis'||nonDisplay.has(kind)){report.nonDisplay++;continue;}
   const publicMessage=role==='user'||(role==='assistant'&&(!m.recipient||m.recipient==='all'));
   const parts=content.parts;const assets=[],segments=[];
   function addImage(value,extra=[]){
    const file=fileId(value),urls=[...new Set([imageUrl(value),...extra.map(imageUrl)].filter(Boolean))];
    if(!file&&!urls.length){if(includeImages){assets.push({file:null,urls:[]});segments.push({image:assets.length-1});}return;}
    const found=assets.find(a=>file&&a.file===file||urls.some(u=>a.urls.includes(u)));
    if(found){found.urls=[...new Set([...found.urls,...urls])];found.matchKeys=[...found.urls];return;}
    assets.push({file,urls,matchKeys:[...urls]});segments.push({image:assets.length-1});
   }
   const refs=Array.isArray(meta.content_references)?meta.content_references:[];
   // Resolve references against the unmodified source before rendering. Offsets are
   // accepted only when in bounds and, if supplied, consistent with matched_text.
   const refImages=refs.filter(r=>r?.type==='image_group');
   const positioned=new Set();
   function groupUrls(r){return [...new Set([...(Array.isArray(r?.images)?r.images.flatMap(i=>[i?.image_result?.content_url||i?.image_result?.url||i?.url]):[]),...(Array.isArray(r?.safe_urls)?r.safe_urls:[])].filter(v=>typeof v==='string'))];}
   function citation(r){const url=r.safe_urls?.[0]||r.url||r.items?.[0]?.url||r.refs?.[0]?.url;const label=typeof r.title==='string'?r.title:typeof r.alt==='string'?r.alt:'Source';try{const u=new URL(url);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!/[\s()]/.test(u.href))return '['+label.replace(/[\[\]\r\n]/g,' ').slice(0,160)+']('+u.href+')';}catch{}return '';}
   function textPart(t,offset=0){
    const ranges=[];let fence=null,at=0;const protectedRanges=[];
    for(const line of t.split('\n')){const f=line.match(/^\s*(`{3,}|~{3,})/);if(f){if(!fence)fence={start:at,token:f[1]};else if(f[1][0]===fence.token[0]&&f[1].length>=fence.token.length){protectedRanges.push([fence.start,at+line.length]);fence=null;}}at+=line.length+1;}if(fence)protectedRanges.push([fence.start,t.length]);
    for(const r of refs){if(!r||!['image_group','citation','webpage','grouped_webpages','url','client_defined_widget'].includes(r.type))continue;
     if(r.type==='client_defined_widget'&&r.category==='code_block')continue;
     const token=typeof r.matched_text==='string'?r.matched_text:'';const x=r.start_idx-offset,y=r.end_idx-offset;
     let hits=[];if(Number.isInteger(r.start_idx)&&Number.isInteger(r.end_idx)&&x>=0&&y>x&&y<=t.length&&(!token||t.slice(x,y)===token))hits.push([x,y]);
     else if(token.length>=3){let i=t.indexOf(token);while(i>=0){hits.push([i,i+token.length]);i=t.indexOf(token,i+token.length);}}
     for(const [start,end] of hits)if(!protectedRanges.some(([a,b])=>start<b&&end>a))ranges.push({r,start,end});
    }
    ranges.sort((a,b)=>a.start-b.start||b.end-a.end);let cursor=0,pending='';
    const flush=()=>{if(pending){segments.push({text:pending});pending='';}};
    for(const hit of ranges){if(hit.start<cursor)continue;pending+=t.slice(cursor,hit.start);const r=hit.r;
     if(r.type==='image_group'){flush();positioned.add(r);const urls=groupUrls(r);if(urls.length)for(const url of urls)addImage(url);else if(includeImages)addImage(null);}
     else if(r.type==='client_defined_widget'){const alt=typeof r.alt==='string'?r.alt.trim():'';if(/^math_block_widget/.test(r.data?.widget_type||'')&&alt)pending+=alt;else report.nonDisplay++;}
     else {const link=citation(r);if(link)pending+=link;}
     cursor=hit.end;
    }
    pending+=t.slice(cursor);flush();
   }
   // Newer "generative UI" answers keep a JSX-like layout source in parts[0], a plain-markdown
   // equivalent in metadata.model_dil_v2.fallbackMarkdown, and the pictures (AsyncImage widgets) only in
   // appData.opGenui.componentResults. content_references has no image_group for them. The fallback marks
   // each picture's position with an image_group{"query":[...]} token, so rebuild segments from it.
   const dil=meta.model_dil_v2,dilFallback=publicMessage&&role==='assistant'&&typeof dil?.fallbackMarkdown==='string'?dil.fallbackMarkdown:'';
   const dilImages=[];
   if(dilFallback){const cr=dil?.appData?.opGenui?.componentResults;if(cr&&typeof cr==='object')for(const v of Object.values(cr)){if(v?.componentName!=='AsyncImage'||!Array.isArray(v.state?.images))continue;for(const im of v.state.images){const urls=[...new Set([im?.content_url,im?.thumbnail_url,im?.original_content_url].map(imageUrl).filter(Boolean))];if(urls.length)dilImages.push({alt:typeof im.title==='string'?im.title.slice(0,160):'',query:typeof im.image_search_query==='string'?im.image_search_query:'',urls,used:false});}}}
   const groupRe=/[\uE200-\uE2FF]?image_group[\uE200-\uE2FF]?(\{[^\n]*?\})[\uE200-\uE2FF]?(?=\s|$)/g;
   const useDil=dilImages.length>0&&/image_group/.test(dilFallback);
   // Undo markdown escapes that the fallback adds to plain text (\~ \. &#124;). Code fences and math
   // (\[..\], \(..\), $$..$$) are left byte-for-byte: their backslashes are meaningful.
   const unescapeMd=t=>t.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$)/g).map((c,i)=>i%2?c:c.replace(/(^[ \t]*(?:#{1,6} [^\n]*?|\d+))?\\([~.!|:<>+#-])/gm,(all,pre,ch)=>pre!==undefined&&/^[ \t]*\d+$/.test(pre)?all:(pre||'')+ch).replace(/&#124;/g,'|').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&')).join('');
   function dilSegments(t){
    const text=x=>{x=unescapeMd(x);if(x.trim())segments.push({text:x,fromFallback:true});};
    let pos=0;
    for(const hit of t.matchAll(groupRe)){
     let obj=null;try{obj=JSON.parse(hit[1]);}catch{}
     const queries=Array.isArray(obj?.query)?obj.query:[''];const picked=[];
     for(const q of queries){const im=dilImages.find(x=>!x.used&&q&&x.query===q)||dilImages.find(x=>!x.used);if(im){im.used=true;picked.push(im);}}
     if(!picked.length)continue;
     text(t.slice(pos,hit.index));pos=hit.index+hit[0].length;
     if(includeImages)for(const im of picked){addImage(im.urls[0],im.urls.slice(1));const last=segments[segments.length-1];if(last?.image!=null&&assets[last.image]){assets[last.image].thumb=true;assets[last.image].alt=im.alt;}}
    }
    text(t.slice(pos));
   }
   let partOffset=0;
   if(Array.isArray(parts))for(const part of parts){
    if(part?.content_type==='image_asset_pointer'||part?.type==='image_asset_pointer'){
     if(publicMessage||['assistant','tool'].includes(role))addImage(part.asset_pointer||part.file_id||part.id||part.url,[part.url,part.download_url,...(Array.isArray(part.safe_urls)?part.safe_urls:[])]);
    }else if(publicMessage&&typeof part==='string'){textPart(part,partOffset);partOffset+=part.length+2;}
    else if(publicMessage&&part&&typeof part.text==='string'&&part.content_type!=='thoughts'){textPart(part.text,partOffset);partOffset+=part.text.length+2;}
   }else if(publicMessage&&typeof content.text==='string')textPart(content.text);
   // Keep the original layout source too: the exporter prefers it (with rendered blocks) when the page shows the answer.
   let sourceSegments=null;if(useDil){sourceSegments=segments.splice(0);dilSegments(dilFallback);}
   if(publicMessage)for(const attachment of Array.isArray(meta.attachments)?meta.attachments:[]){if(/^image\//i.test(attachment?.mime_type||attachment?.mimeType||'')||/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment?.name||''))addImage(attachment.id||attachment.file_id||attachment.asset_pointer||attachment.url,[attachment.url,attachment.download_url]);}
   if(publicMessage&&includeImages)for(const ref of refImages)if(!positioned.has(ref)){
    // Do not append an unanchored image group to the end of the answer.
    report.unpositionedImages=(report.unpositionedImages||0)+groupUrls(ref).length;
   }
   // Prefer the service-provided plain/document fallback when the original presentation is not available.
   // Never export hidden messages or internal/tool text just because a node appears in the history tree.
   const fallback=publicMessage&&role==='assistant'&&typeof meta.model_dil_v2?.fallbackMarkdown==='string'?meta.model_dil_v2.fallbackMarkdown.trim():'';
   const text=segments.map(s=>s.text??'[Image]').join('\n');
   const inlineAssets=[];if(includeImages){for(const t of [...segments.map(x=>x.text||''),fallback]){let fence=null;for(const line of t.split(/\r?\n/)){const f=line.match(/^\s*(`{3,}|~{3,})/);if(f){if(!fence)fence=f[1];else if(f[1][0]===fence[0]&&f[1].length>=fence.length)fence=null;continue;}if(fence)continue;for(const hit of line.matchAll(/!\[([^\]\n]*)\]\(([^\s)]+)\)/g)){const ref=hit[2],url=imageUrl(ref),file=fileId(ref);if((url||file)&&!inlineAssets.some(a=>a.reference===ref))inlineAssets.push({reference:ref,file,urls:url?[url]:[]});}}}}
   if(!publicMessage&&(!includeImages||!assets.some(a=>a.file||a.urls.length))){report.nonDisplay++;continue;}
   if(!text.trim()&&!assets.length&&!fallback){report.empty++;continue;}
   if(fallback)report.fallbackAvailable++;
   report.imageReferences+=assets.length+inlineAssets.length;
   messages.push({id:m.id||node.id,role:publicMessage?role:'assistant',text,segments,...(sourceSegments?{sourceSegments}:{}),assets,inlineAssets,...(fallback?{fallbackText:unescapeMd(fallback)}:{})});
  }
  if(!messages.length||!messages.some(m=>m.role==='user'))return null;
  const ids=new Set([...seen].flatMap(k=>[k,map[k]?.message?.id]).filter(Boolean));
  const visibleIds=[...document.querySelectorAll('[data-message-author-role][data-message-id],[data-chatgpt-selection-message-id]')].filter(e=>e.getClientRects().length&&!e.closest('[hidden],[aria-hidden="true"]')).map(e=>e.getAttribute('data-message-id')||e.getAttribute('data-chatgpt-selection-message-id')).filter(x=>x&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(x));
  if(visibleIds.some(x=>!ids.has(x)))return null;
  return {id,title:typeof obj.title==='string'?obj.title:'',messages:messages.reverse(),unsupported,verified:true,contentReport:report};
 }
 try{
  const path='/backend-api/conversation/'+encodeURIComponent(id);
  let res=await get(path);let imageHeaders={};
  async function sessionHeaders(){
   const session=await get('/api/auth/session');
   if(!session.ok)return null;
   const token=(await session.json()).accessToken;
   if(typeof token!=='string'||!token)return null;
   const headers={Authorization:'Bearer '+token};
   const account=(document.cookie||'').match(/(?:^|;\s*)_account=([^;]+)/)?.[1];
   if(account){try{const value=decodeURIComponent(account);if(/^[A-Za-z0-9_-]{4,100}$/.test(value))headers['ChatGPT-Account-Id']=value;}catch{}}
   return headers;
  }
  if([401,403,404].includes(res.status)){
   const headers=await sessionHeaders();if(!headers)return {ok:false,error:'ChatGPT session unavailable.'};
   res=await get(path,headers);imageHeaders=headers;
  }
  if(!res.ok)return {ok:false,error:'ChatGPT history request returned HTTP '+res.status+'.'};
  const snapshot=parse(await res.json());
  if(location.pathname.match(/\/c\/([^/]+)\/?$/)?.[1]!==id)return {ok:false,error:'Conversation changed during export.'};
  if(!snapshot)return {ok:false,error:'History branch or visible message IDs could not be verified.'};
  // Only request image IDs in the verified branch, from the same origin. Never forward credentials to a redirect.
  if(includeImages&&snapshot.messages.some(m=>[...(m.assets||[]),...(m.inlineAssets||[])].some(a=>a.file||a.urls?.some(u=>u.startsWith(location.origin))))&&!Object.keys(imageHeaders).length){try{imageHeaders=await sessionHeaders()||{};}catch{}}
  clearTimeout(timer);
  if(includeImages){
   const imageController=new AbortController();const imageTimer=setTimeout(()=>imageController.abort(),30000);
   const cache=new Map();let bytes=0;const recovery={};const record=k=>{recovery[k]=(recovery[k]||0)+1;};snapshot.imageRecovery=recovery;const jobs=snapshot.messages.flatMap(m=>[...(m.assets||[]),...(m.inlineAssets||[])]);
   // Image responses can be binary or a small JSON descriptor. Never send explicit
   // authentication to asset hosts; only same-origin file endpoints receive it.
   const trusted=u=>u.protocol==='https:'&&!u.username&&!u.password&&((u.origin===location.origin&&/^\/backend-api\/(?:estuary\/content|files\/|sandbox\/)/.test(u.pathname))||/(^|\.)(oaiusercontent\.com|oaistatic\.com|images\.openai\.com|cdn\.openai\.com|blob\.core\.windows\.net)$/.test(u.hostname));
   async function resolveResponse(r,signal,pending){
    if(!r?.ok){record('HTTP '+(r?.status||0));return null;}
    if(/application\/json/i.test(r.headers.get('content-type')||'')){
     if(Number(r.headers.get('content-length'))>65536)return null;
     const raw=await r.text();if(raw.length>65536)return null;
     const meta=JSON.parse(raw);const ref=meta.download_url||meta.url||meta.file_url;
     if(typeof ref!=='string')return null;const u=new URL(ref,location.origin);
     if(!trusted(u)){record('download host not permitted');return null;}
     if(u.origin!==location.origin)pending.add(u.href);
     r=await fetch(u.href,{credentials:u.origin===location.origin?'include':'omit',redirect:'follow',signal,referrerPolicy:'no-referrer',cache:'no-store'});
    }
    if(!r.ok){record('download HTTP '+r.status);return null;}if(r.url&&!trusted(new URL(r.url))){record('final host not permitted');return null;}const type=r.headers.get('content-type')||'';if(type&&!/^image\/(png|jpeg|webp|gif|bmp|avif)(?:;|$)/i.test(type)&&!/^application\/octet-stream(?:;|$)/i.test(type)){record('unexpected response type');return null;}
    if(Number(r.headers.get('content-length'))>12000000)return null;
    const blob=await r.blob();if(!blob.size||blob.size>12000000)return null;
    return blob;
   }
   async function decode(blob){
    const bitmap=await createImageBitmap(blob);try{const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.94);if(bytes+data.length>24000000){record('image budget');return null;}bytes+=data.length;return data;}finally{bitmap.close();}
   }
   async function load(asset){
    if(imageController.signal.aborted)return {data:null,pendingUrls:[]};
    const pending=new Set();const f=asset.file?encodeURIComponent(asset.file):null;
    const candidates=[...(asset.urls||[]),...(f?['/backend-api/estuary/content?id='+f,'/backend-api/files/download/'+f+'?post_id=&shared_conversation_id=&inline=false&download_intent=false','/backend-api/files/download/'+f,'/backend-api/files/'+f+'/download'].map(x=>location.origin+x):[])];
    // Prefer real references before synthesizing endpoint URLs. Try unauthenticated CDN retrieval
    // and use session authorization only for the original ChatGPT file endpoints.
    for(const ref of new Set(candidates)){
     if(imageController.signal.aborted)break;
     let url;try{url=new URL(ref,location.origin);}catch{continue;}if(!trusted(url))continue;
     const local=url.origin===location.origin;if(!local)pending.add(url.href);
     for(const headers of local&&Object.keys(imageHeaders).length?[imageHeaders,{}]:[{}]){
      const c=new AbortController();const stop=()=>c.abort();imageController.signal.addEventListener('abort',stop,{once:true});const t=setTimeout(stop,4500);
      try{const r=await fetch(url.href,{credentials:local?'include':'omit',headers,signal:c.signal,redirect:Object.keys(headers).length?'error':'follow',cache:'no-store',referrerPolicy:'no-referrer'});const blob=await resolveResponse(r,c.signal,pending);if(!blob)continue;const data=await decode(blob);if(data)return {data,pendingUrls:[]};
      }catch(e){record(e?.name==='AbortError'?'request timeout':e?.name==='InvalidStateError'?'image decode failed':'network or redirect error');}finally{clearTimeout(t);imageController.signal.removeEventListener('abort',stop);}
     }
    }return {data:null,pendingUrls:[...pending].slice(0,6)};
   }
   let cursor=0;try{await Promise.all(Array.from({length:Math.min(5,jobs.length)},async()=>{while(cursor<jobs.length&&!imageController.signal.aborted){const asset=jobs[cursor++];if(!asset.file&&!asset.urls?.length){record('missing image reference');continue;}const key=asset.file||asset.urls[0];if(!cache.has(key))cache.set(key,load(asset));const result=await cache.get(key);asset.data=result.data;asset.pendingUrls=result.pendingUrls;}}));}finally{clearTimeout(imageTimer);}
   if(cursor<jobs.length)recovery['image time budget']=(recovery['image time budget']||0)+jobs.length-cursor;
  }
  if(location.pathname.match(/\/c\/([^/]+)\/?$/)?.[1]!==id)return {ok:false,error:'Conversation changed during export.'};
  return {ok:true,snapshot};
 }catch(e){return {ok:false,error:e.name==='AbortError'?'History request timed out.':'ChatGPT history request failed.'};}finally{clearTimeout(timer);}
}
