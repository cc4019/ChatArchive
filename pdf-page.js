'use strict';
(async()=>{
 const $=id=>document.getElementById(id),status=$('status'),bar=$('progress'),detail=$('detail');
 let cancelled=false,downloadId=null,options;
 let pageCount=0;let lastReport=null;let intermediateHtml=null,intermediateName=null;
 function completed(result,blob,item){
  $('filename').textContent=item.filename?.split(/[\\/]/).pop()||result.filename;
  const bytes=item.fileSize>0?item.fileSize:blob.size;
  const size=bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':(bytes/1024).toFixed(1)+' KB';
  $('file-meta').textContent=[result.count+' messages',pageCount? pageCount+' PDF pages':null,size].filter(Boolean).join(' · ');
  $('file-warning').hidden=!result.omitted;
  if(result.mathStats?.detected){$('math-meta').hidden=false;$('math-meta').textContent=`Formulas rendered: ${result.mathStats.embedded} / ${result.mathStats.detected}`;}
  if(options.images&&result.imageStats){const {embedded,detected}=result.imageStats;const v=result.visualStats;$('asset-meta').textContent=`Images embedded: ${embedded} / ${detected} detected`+(v?.detected?` · Static visuals: ${v.embedded} / ${v.detected}`:''); if(embedded<detected){const causes=Object.entries(result.imageStats.failures||{}).map(([k,v])=>k+': '+v).join(', ');if(causes)$('asset-meta').textContent+=' · Recovery notes: '+causes;} $('asset-meta').hidden=false;}
  lastReport={version:'3.3.0',messages:result.count,imageStats:result.imageStats,visualStats:result.visualStats,fidelity:result.fidelity,contentReport:result.contentReport,mathStats:result.mathStats,source:result.source,format:options.format};
  if(result.fidelity?.unavailableBlocks){$('asset-meta').hidden=false;$('asset-meta').textContent+=' · '+result.fidelity.unavailableBlocks+' rendered blocks unavailable.';}
  
  $('copy-report').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(lastReport,null,2));$('action-status').textContent='Export diagnostics copied. No chat text or URLs included.';}catch{$('action-status').textContent='Could not copy diagnostics.';}};
  $('open-file').textContent=options.format==='pdf'?'Open PDF':'Open file';
  $('save-html').hidden=!intermediateHtml;
  if(result.fidelity?.unpositionedImages||result.fidelity?.unpositionedVisuals){$('file-warning').hidden=false;$('asset-meta').hidden=false;$('asset-meta').textContent+=' · '+((result.fidelity.unpositionedImages||0)+(result.fidelity.unpositionedVisuals||0))+' assets had uncertain placement; not guessed.';}
  $('working').hidden=true;$('success').hidden=false;$('success-title').focus();
 }
 $('save-html').onclick=async()=>{if(!intermediateHtml)return;const u=URL.createObjectURL(new Blob([intermediateHtml],{type:'text/html;charset=utf-8'}));try{await chrome.downloads.download({url:u,filename:intermediateName,saveAs:false,conflictAction:'uniquify'});$('action-status').textContent='Offline HTML download started.';}catch{$('action-status').textContent='HTML download could not be started.';}finally{setTimeout(()=>URL.revokeObjectURL(u),60000);}};
 $('open-file').onclick=async()=>{try{await chrome.downloads.open(downloadId);}catch(e){$('action-status').textContent='Could not open automatically. Open the file from Chrome Downloads (Ctrl+J or Cmd+Shift+J).';}};
 $('back').onclick=async()=>{try{const tab=await chrome.tabs.update(options.tabId,{active:true});if(tab.windowId!=null)await chrome.windows.update(tab.windowId,{focused:true});}catch(e){$('action-status').textContent='The original conversation tab is no longer available.';}};
 const check=()=>{if(cancelled)throw Error('Cancelled.');};
 const stage=(n,text,extra='')=>{check();bar.value=n;status.textContent=text;detail.textContent=extra;[...$('steps').children].forEach((el,i)=>{el.style.fontWeight=i===n?'bold':'normal';el.style.color=i<n?'#226b55':'#54655d';});};
 $('cancel').onclick=()=>{cancelled=true;if(downloadId!==null)chrome.downloads.cancel(downloadId).catch(()=>{});status.textContent='Export cancelled.';detail.textContent='No further processing will occur.';$('cancel').hidden=true;$('retry').hidden=false;};
 $('retry').onclick=()=>location.reload();
 $('diagnostic').onclick=async()=>{try{await chrome.scripting.executeScript({target:{tabId:options.tabId},files:['exporter.js']});const [{result}]=await chrome.scripting.executeScript({target:{tabId:options.tabId},func:()=>globalThis.chatArchiveExport({format:'diagnostic'})});if(!result?.ok)throw Error('Diagnostics unavailable');await navigator.clipboard.writeText(result.diagnostic);$('diagnostic-status').textContent='Copied structure counts and attribute names, without chat text.';}catch(e){$('diagnostic-status').textContent=e.message;}};
 $('partial').onclick=()=>{location.hash=encodeURIComponent(JSON.stringify({...options,scope:'loaded'}));location.reload();};
 async function limited(p,ms){let t;try{return await Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('Operation timed out.')),ms);})]);}finally{clearTimeout(t);}}
 async function inject(func,args=[],world='ISOLATED'){check();const [{result}]=await limited(chrome.scripting.executeScript({target:{tabId:options.tabId},world,func,args}),75000);check();return result;}
 try{
  options=JSON.parse(decodeURIComponent(location.hash.slice(1)));if(!Number.isInteger(options.tabId)||!['all','loaded','latest','page'].includes(options.scope)||!['pdf','print','md','html'].includes(options.format))throw Error('Invalid export options.');
  const scope=options.scope;
  stage(0,'Reading conversation…','Fetching history and available image files from ChatGPT, without scrolling.');
  let snapshot=null,warning='';
  if(scope==='all'){
   if(!options.id)throw Error('Full export requires a saved conversation.');
   const response=await inject(acquireConversation,[options.id,options.images],'MAIN');
   if(response?.ok)snapshot=response.snapshot;
   else {warning=response?.error||'History request failed.';const state=await inject(readConversationState,[],'MAIN');if(state?.id===options.id&&state.messages?.some(m=>m.role==='user'))snapshot=state;}
   if(!snapshot)throw Error(warning+' Full history unavailable. Retry or explicitly export loaded messages only.');
  }
  else if(scope!=='page'&&options.id){
   // Partial scopes: still read the server history so pictures can be recovered from their source URLs.
   try{const response=await inject(acquireConversation,[options.id,options.images],'MAIN');if(response?.ok&&response.snapshot?.verified)snapshot=response.snapshot;}catch{}
  }
  stage(1,'Checking conversation history…',snapshot?`${snapshot.messages.length} messages found. ${snapshot.verified?'Server branch checked.':'Application state only; full history cannot be confirmed.'}`:'Selected scope may be partial.');
  if(scope==='all'&&!snapshot.verified)throw Error(warning+' Only unverified application state is available. Full export stopped; loaded-only export is available.');
  if(snapshot&&options.images){stage(2,'Recovering image assets…','Trying available original image sources.');await recoverCdnAssets(snapshot,(n,total)=>{check();detail.textContent=`Recovering image assets: ${n} / ${total} processed.`;},check);}
  await limited(chrome.scripting.executeScript({target:{tabId:options.tabId},files:['exporter.js']}),15000);check();
  stage(2,'Preparing document…',snapshot?`${snapshot.messages.length} messages in the current branch.`:'Reading loaded content only.');
  const result=await inject(async opts=>globalThis.chatArchiveExport(opts),[{...options,snapshot,job:true}]);
  if(!result?.ok)throw Error(result?.error||'Document preparation failed.');
  stage(3,'Rendering document…',`${result.count} messages prepared.${result.omitted?' Some rich content may be omitted.':''}`);
  let blob;const rendered={image:0,visual:0,math:0};
  if(options.format!=='md'){detail.textContent='Typesetting mathematical formulas locally…';const math=await renderArchiveMath(result.html,options.fontSize,check);result.html=math.html;result.mathStats=math.stats;if(math.stats.failed)result.omitted=true;}
  if(options.format==='pdf'){intermediateHtml=result.html;intermediateName=result.filename.replace(/\.pdf$/i,'.html');}
  if(options.format==='pdf')blob=await archivePdf(result.html,options.fontSize,n=>{check();pageCount=n;detail.textContent=`${result.count} messages · ${n} PDF pages rendered. Total pages not yet known.`;},rendered);
  else blob=new Blob([options.format==='md'?result.text:result.html],{type:options.format==='md'?'text/markdown;charset=utf-8':'text/html;charset=utf-8'});
  if(options.format==='pdf'&&options.images){for(const [key,kind] of [['imageStats','image'],['visualStats','visual']]){if(result[key]){if(rendered[kind]<result[key].embedded)result.omitted=true;result[key].embedded=rendered[kind];}}}
  if(options.format==='pdf'){result.fidelity=result.fidelity||{};result.fidelity.nativeLayoutBlocks=rendered.layout||0;result.fidelity.layoutFallback=rendered.layoutFallback||0;if(rendered.layoutFallback)result.omitted=true;}
  check();stage(4,'Downloading…');const url=URL.createObjectURL(blob);
  if(options.format==='print'){await chrome.tabs.create({url,active:true});stage(5,'Print preview opened.','Use Cmd+P or Ctrl+P and choose Save as PDF. Keep this tab open until finished.');}
  else {
   downloadId=await chrome.downloads.download({url,filename:result.filename,saveAs:false,conflictAction:'uniquify'});check();
   const start=Date.now();while(true){check();const [item]=await chrome.downloads.search({id:downloadId});if(item?.state==='complete'){stage(5,'Download complete.',`${result.count} messages · ${result.filename}${result.omitted?' · Some rich content omitted.':''}`);completed(result,blob,item);URL.revokeObjectURL(url);break;}if(item?.state==='interrupted')throw Error('Download interrupted: '+(item.error||'unknown error'));if(Date.now()-start>120000)throw Error('Download still pending. Check Chrome Downloads.');await new Promise(r=>setTimeout(r,500));}
  }
  $('cancel').hidden=true;
 }catch(e){if(!cancelled){status.textContent='Export stopped.';detail.textContent=e.message;$('retry').hidden=false;$('partial').hidden=options?.scope!=='all';$('cancel').hidden=true;}}
})();
