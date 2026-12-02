'use strict';
const $=id=>document.getElementById(id);
$('export').addEventListener('click',async()=>{
 $('export').disabled=true;
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.url||!['https://chatgpt.com','https://chat.openai.com'].includes(new URL(tab.url).origin))throw Error('Open a ChatGPT conversation first.');
  const id=new URL(tab.url).pathname.match(/\/c\/([^/]+)\/?$/)?.[1]||'';
  const options={tabId:tab.id,id,format:$('format').value,scope:$('scope').value,questions:$('questions').checked,images:$('images').checked,fontSize:Number($('fontSize').value)};
  await chrome.tabs.create({url:chrome.runtime.getURL('pdf.html#'+encodeURIComponent(JSON.stringify(options))),active:true});
 }catch(e){$('status').textContent=e.message;$('export').disabled=false;}
});
$('diagnostic').addEventListener('click',async()=>{try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.url||!['https://chatgpt.com','https://chat.openai.com'].includes(new URL(tab.url).origin))throw Error('Open ChatGPT first.');await chrome.scripting.executeScript({target:{tabId:tab.id},files:['exporter.js']});const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>globalThis.chatArchiveExport({format:'diagnostic'})});if(!result?.ok)throw Error(result?.error||'Diagnostics failed');await navigator.clipboard.writeText(result.diagnostic);$('status').textContent='Structure diagnostics copied. No message text included.';}catch(e){$('status').textContent=e.message;}});
