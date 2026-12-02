'use strict';
// Convert only explicitly identified TeX spans into self-contained raster graphics.
// No source code from a conversation is executed; no external resource is loaded.
async function renderArchiveMath(html,fontSize=10,check=()=>{}){
 const doc=new DOMParser().parseFromString(html,'text/html'),nodes=[...doc.querySelectorAll('[data-archive-math]')];
 const stats={detected:nodes.length,embedded:0,failed:0};
 if(!nodes.length)return {html,stats};
 try{if(!globalThis.MathJax?.startup?.promise)throw Error('Math renderer unavailable');await Promise.race([MathJax.startup.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Math startup timeout')),5000))]);}catch{return {html,stats:{...stats,failed:nodes.length}};}
 for(const node of nodes){check();const tex=node.textContent,display=node.dataset.archiveMath==='display';try{
  if(!tex.trim()||tex.length>16000||/\\(?:require|href|url|class|style|htmlId|includegraphics|cssId|unicode|def|gdef|newcommand|renewcommand|input|write)\b/i.test(tex))throw Error('Unsupported TeX');
  const container=MathJax.tex2svg(tex,{display,em:16,ex:8,containerWidth:800});const svg=container.querySelector('svg');if(!svg||container.querySelector('[data-mml-node="merror"]'))throw Error('Formula conversion failed');
  const vb=svg.getAttribute('viewBox').split(/\s+/).map(Number);if(vb.length!==4||!vb.every(Number.isFinite)||vb[2]<=0||vb[3]<=0)throw Error('Invalid formula bounds');
  const widthPt=vb[2]/1000*fontSize,heightPt=vb[3]/1000*fontSize,scale=Math.min(4,1800/Math.max(widthPt,heightPt));
  svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width',String(Math.max(1,Math.ceil(widthPt*scale))));svg.setAttribute('height',String(Math.max(1,Math.ceil(heightPt*scale))));svg.setAttribute('color','#202823');
  const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));await image.decode();
  const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0);const im=doc.createElement('img');im.src=c.toDataURL('image/png');im.alt=tex;im.dataset.archiveKind='math';im.dataset.archiveWidth=String(widthPt);im.dataset.archiveDisplay=display?'block':'inline';im.style.width=widthPt+'pt';im.style.maxWidth='100%';im.style.height='auto';if(display){im.style.display='block';im.style.margin='8px auto';}else{im.style.verticalAlign='middle';}node.replaceWith(im);stats.embedded++;
 }catch{stats.failed++;node.textContent=(display?'[Formula unavailable: ':'')+tex+(display?']':'');}}
 return {html:'<!doctype html>'+doc.documentElement.outerHTML,stats};
}
