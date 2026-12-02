'use strict';
// Independent local renderer. Page-sized JPEGs avoid font embedding and external libraries.
async function archivePdf(html, size, progress=()=>{}, renderStats=null) {
 const doc=new DOMParser().parseFromString(html,'text/html');
 const font=[8,9,10,11,12,14].includes(size)?size:10;
 const W=612,H=792,M=38,S=2.5, bottom=H-M-15;
 const pages=[];let canvas,ctx,y;
 function newPage(){canvas=document.createElement('canvas');canvas.width=W*S;canvas.height=H*S;ctx=canvas.getContext('2d');ctx.scale(S,S);ctx.fillStyle='white';ctx.fillRect(0,0,W,H);ctx.textBaseline='top';y=M;}
 async function finish(){ctx.fillStyle='#64748b';ctx.font='8px sans-serif';ctx.fillText('ChatArchive  •  '+(pages.length+1),M,H-25);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.94));if(!blob)throw Error('Canvas encoding failed');pages.push(new Uint8Array(await blob.arrayBuffer()));progress(pages.length);canvas.width=0;canvas.height=0;await new Promise(r=>setTimeout(r,0));}
 async function room(h){if(y+h>bottom&&y>M){await finish();newPage();}}
 function setFont(st){ctx.font=`${st.italic?'italic ':''}${st.bold?'bold ':''}${st.size}px ${st.mono?MONO:'system-ui, sans-serif'}`;ctx.fillStyle=st.color||'#202823';}
 const MONO='Menlo, "SF Mono", ui-monospace, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';
 const base={size:font};
 const inlineMath=new Map();for(const n of doc.querySelectorAll('img[data-archive-display="inline"]')){try{const im=new Image();im.src=n.getAttribute('src');await im.decode();const w=Number(n.dataset.archiveWidth);if(w>0&&im.naturalWidth>0)inlineMath.set(n,{im,w,h:w*im.naturalHeight/im.naturalWidth});}catch{}}
 const isInlineMath=n=>n?.nodeType===1&&inlineMath.has(n);
 const hasBlockImage=n=>n.nodeType===1&&[...n.querySelectorAll('img')].some(im=>!isInlineMath(im));
 function runs(n,st){if(n.nodeType===3)return [{text:n.nodeValue,st}];if(n.nodeType!==1)return [];let t=n.tagName; if(t==='BR')return [{text:'\n',st}];if(t==='IMG')return isInlineMath(n)?[{text:'',math:inlineMath.get(n),st}]:[{text:'[Image: '+(n.alt||'embedded')+']',st}];let a={...st};if(['B','STRONG','TH'].includes(t))a.bold=true;if(['I','EM'].includes(t))a.italic=true;if(t==='CODE'){a.mono=true;if(!n.closest('pre')){a.code=true;a.size=st.size*.92;a.color='#1f2328';}}if(t==='A')a.color='#226b55';return [...n.childNodes].flatMap(c=>runs(c,a));}
 function wrap(rs,width,pre=false){let lines=[],line=[],x=0;const push=()=>{lines.push(line);line=[];x=0;};const seg=new Intl.Segmenter(undefined,{granularity:'grapheme'});for(const r of rs){if(r.math){const k=Math.min(1,width/r.math.w),w=r.math.w*k,h=r.math.h*k;if(x+w>width&&line.length)push();line.push({...r,x,w,h});x+=w;continue;}setFont(r.st);let value=pre?r.text.replace(/\t/g,'    '):r.text.replace(/[^\S\n]+/g,' ');for(const token of value.match(/\n|[^\S\n]+|[^\s]+/gu)||[]){if(token==='\n'){push();continue;}const w=ctx.measureText(token).width;if(!pre&&!line.length&&!token.trim())continue;if(x+w>width&&line.length&&w<=width){push();if(!pre&&!token.trim())continue;}if(w>width){for(const {segment:g} of seg.segment(token)){const gw=ctx.measureText(g).width;if(x+gw>width&&line.length)push();line.push({text:g,st:r.st,x});x+=gw;}}else{line.push({text:token,st:r.st,x});x+=w;}}}if(line.length||!lines.length)push();return lines;}
 function lineHeight(line,min){return Math.max(min,...line.map(r=>r.math?r.h+2:0));}
 function paint(line,x,top,lh){for(const r of line){if(r.math){ctx.drawImage(r.math.im,x+r.x,top+(lh-r.h)/2,r.w,r.h);if(renderStats)renderStats.math=(renderStats.math||0)+1;}else{setFont(r.st);if(r.st.code){const tw=ctx.measureText(r.text).width,ph=r.st.size*1.45;ctx.fillStyle='#e6e8eb';ctx.beginPath();ctx.roundRect(x+r.x-1.2,top+(lh-ph)/2,tw+2.4,ph,3);ctx.fill();setFont(r.st);}ctx.fillText(r.text,x+r.x,top+(lh-r.st.size*1.5)/2);}}}
 async function paragraph(rs,st,indent=0,pre=false,gap=4){const lines=wrap(rs,W-2*M-indent,pre),lh=st.size*1.5;for(const l of lines){const height=lineHeight(l,lh);await room(height);paint(l,M+indent,y,height);y+=height;}y+=gap;}
 async function table(n,indent){const rows=[...n.rows];const cols=Math.max(1,...rows.map(r=>r.cells.length));const cw=(W-2*M-indent)/cols,st={size:font*.9};const lh=st.size*1.5;for(const row of rows){const cells=[...row.cells].map(c=>wrap(runs(c,st),Math.max(6,cw-8)));const max=Math.max(1,...cells.map(c=>c.length));for(let i=0;i<max;i++){const height=Math.max(lh,...cells.map(c=>lineHeight(c[i]||[],lh)));await room(height+4);for(let j=0;j<cols;j++){const x=M+indent+j*cw;ctx.strokeStyle='#ccd6cf';ctx.lineWidth=.45;ctx.strokeRect(x,y,cw,height+4);if(cells[j]?.[i])paint(cells[j][i],x+4,y+2,height);}y+=height+4;}for(let j=0;j<row.cells.length;j++){const pics=[...row.cells[j].querySelectorAll('img')].filter(im=>!isInlineMath(im));if(pics.length){await paragraph([{text:`Image(s) from column ${j+1}:`,st:{...base,bold:true}}],base,indent);for(const pic of pics)await image(pic,indent+8);}}}y+=7;}
 async function image(n,indent){const src=n.getAttribute('src')||'';if(!/^data:image\/(png|jpeg|webp);base64,/i.test(src)){await paragraph([{text:'[Image unavailable]',st:base}],base,indent);return;}try{const im=new Image();im.src=src;await im.decode();const requested=Number(n.dataset.archiveWidth);const maxWidth=Number.isFinite(requested)&&requested>0?Math.min(W-2*M-indent,requested):W-2*M-indent;const scale=Math.min(maxWidth/im.naturalWidth,(bottom-M-12)/im.naturalHeight,1);const w=im.naturalWidth*scale,h=im.naturalHeight*scale;await room(h+6);ctx.drawImage(im,M+indent+(W-2*M-indent-w)/2,y,w,h);y+=h+6;if(renderStats){const kind=n.dataset.archiveKind==='math'?'math':n.dataset.archiveKind==='visual'?'visual':'image';renderStats[kind]=(renderStats[kind]||0)+1;}}catch{await paragraph([{text:'[Image unavailable]',st:base}],base,indent);}}
 // Render a self-contained static HTML block via the browser's SVG image decoder.
 // No screenshot API, no page switching, no source execution or external resource fetch.
 async function nativeBlock(node,indent){
  if(!node.querySelector('img')&&!node.matches('[data-archive-layout]'))return false;
  let host=null;
  try{
   const width=W-2*M-indent;if(width<80)return false;
   const tags=new Set('div span p h1 h2 h3 h4 h5 h6 strong b em i s del blockquote pre code ul ol li table thead tbody tfoot tr th td hr br a img sup sub dl dt dd'.split(' '));
   const styles=new Set(['display','grid-template-columns','gap','align-items','min-width','width','max-width','height','vertical-align','margin','background-color','color','padding','border-radius']);
   function safeCopy(n){if(n.nodeType===3)return document.createTextNode(n.nodeValue);if(n.nodeType!==1)return null;const tag=n.localName;if(!tags.has(tag))return null;const c=document.createElement(tag);
    if(tag==='img'){const src=n.getAttribute('src')||'';if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(src))throw Error('Nonembedded image');c.src=src;c.alt=n.alt||'';c.dataset.archiveKind=n.dataset.archiveKind||'image';if(n.dataset.archiveDisplay)c.dataset.archiveDisplay=n.dataset.archiveDisplay;}
    for(const a of ['colspan','rowspan','start'])if(/^\d{1,3}$/.test(n.getAttribute(a)||''))c.setAttribute(a,n.getAttribute(a));
    for(const prop of n.style){const value=n.style.getPropertyValue(prop);if(styles.has(prop)&&!/(url\s*\(|@|expression|javascript|[<>])/i.test(value))c.style.setProperty(prop,value);}
    for(const ch of n.childNodes){const t=safeCopy(ch);if(t)c.append(t);}return c;
   }
   const content=safeCopy(node);if(!content)return false;
   const css=`*{box-sizing:border-box}div,p,span,td,th,li{overflow-wrap:anywhere;min-width:0}p{margin:.5em 0}h1,h2,h3,h4,h5,h6{margin:.6em 0;line-height:1.3}h1{font-size:1.65em}h2{font-size:1.35em}h3{font-size:1.18em}ul,ol{margin:.5em 0;padding-left:1.6em}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:.92em}td,th{border:1px solid #ccd6cf;padding:5px;text-align:left;vertical-align:top}img{max-width:100%;height:auto;object-fit:contain}img:not([data-archive-display="inline"]){max-height:640px;display:block;margin:5px auto}pre{white-space:pre-wrap;background:#ececec;padding:10px 12px;border-radius:12px}code{font-family:Menlo,monospace}:not(pre)>code{background:#e6e8eb;border-radius:4px;padding:0 .3em}a{color:#226b55}blockquote{border-left:2px solid #aabdb0;padding-left:8px;margin-left:0}`;
   host=document.createElement('div');host.style.cssText='position:fixed;left:-100000px;top:0;pointer-events:none;';const shadow=host.attachShadow({mode:'closed'});const st=document.createElement('style');st.textContent=css;const root=document.createElement('div');root.style.cssText=`width:${width}px;font:${font}px/1.45 system-ui,sans-serif;background:white;color:#202823;padding:2px;display:flow-root`;root.append(content);shadow.append(st,root);document.body.append(host);
   await Promise.all([...root.querySelectorAll('img')].map(im=>im.decode()));
   const height=Math.ceil(root.getBoundingClientRect().height)+2;if(height<2||height>2400)return false;
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width*S)}" height="${Math.ceil(height*S)}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${new XMLSerializer().serializeToString(root)}</div></foreignObject></svg>`;
   if(svg.length>24000000)return false;
   const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await im.decode();
   // Check origin-clean before modifying the current PDF page; fall back to the standard renderer on failure.
   const probe=document.createElement('canvas');probe.width=1;probe.height=1;const pc=probe.getContext('2d');pc.drawImage(im,0,0,1,1);pc.getImageData(0,0,1,1);
   const scale=Math.min(1,(bottom-M-8)/height);if(scale<.48)return false;
   await room(height*scale+6);ctx.drawImage(im,M+indent+(width-width*scale)/2,y,width*scale,height*scale);y+=height*scale+6;
   if(renderStats){for(const img of root.querySelectorAll('img')){const k=img.dataset.archiveKind==='math'?'math':img.dataset.archiveKind==='visual'?'visual':'image';renderStats[k]=(renderStats[k]||0)+1;}renderStats.layout=(renderStats.layout||0)+1;}
   return true;
  }catch{return false;}finally{host?.remove();}
 }

 // ChatGPT-style code block: light gray rounded box, language header, syntax colours, wrapped lines,
 // short blocks kept on one page, long blocks split with the box continuing on the next page.
 async function codeBlock(n,indent){
  const lang=n.dataset.lang||(n.querySelector('code')?.className.match(/language-([\w+#.-]+)/)||[])[1]||'';
  const hl=typeof highlightCode==='function'?highlightCode(n.textContent,lang):{label:lang?lang:'Text',lines:n.textContent.replace(/\n+$/,'').split('\n').map(t=>t?[{t,c:null}]:[])};
  const x0=M+indent,bw=W-2*M-indent,padX=12,padB=10,topFirst=10,topCont=7,R=11,GAP=8;
  const fs=font*.9,lh=fs*1.5,codeW=bw-2*padX;
  const labelSize=Math.max(8,font*.85),hh=topFirst+labelSize*1.4+6;
  const codeFont=`${fs}px ${MONO}`;ctx.font=codeFont;
  const cw=ctx.measureText('M').width||fs*.6;
  const rows=[];
  for(const line of hl.lines){
   let row=[],x=0;
   for(const tk of line){
    for(const piece of tk.t.match(/\s+|\S+/gu)||[]){
     const w=piece.length*cw;
     if(x+w<=codeW){row.push({t:piece,c:tk.c,x});x+=w;continue;}
     if(!/\S/.test(piece)){if(row.length){rows.push(row);row=[];x=0;}continue;}
     if(w<=codeW&&row.length){rows.push(row);row=[];x=0;row.push({t:piece,c:tk.c,x});x+=w;continue;}
     // very long token: break by characters
     for(const ch of Array.from(piece)){if(x+cw>codeW&&row.length){rows.push(row);row=[];x=0;}row.push({t:ch,c:tk.c,x});x+=cw;}
    }
   }
   rows.push(row);
  }
  if(!rows.length)rows.push([]);
  const rect=(top,h,rt,rb)=>{ctx.fillStyle='#ebebeb';ctx.beginPath();ctx.roundRect(x0,top,bw,h,[rt,rt,rb,rb]);ctx.fill();};
  const header=top=>{ctx.fillStyle='#6b7280';ctx.font=`bold ${labelSize}px ${MONO}`;ctx.fillText('</>',x0+padX,top+topFirst);const iw=ctx.measureText('</>').width;ctx.fillStyle='#374151';ctx.font=`600 ${labelSize}px system-ui, sans-serif`;ctx.fillText(hl.label,x0+padX+iw+6,top+topFirst);};
  const paintRows=(from,to,top)=>{ctx.font=codeFont;ctx.textBaseline='top';for(let i=from;i<to;i++){for(const tk of rows[i]){ctx.fillStyle=tk.c||'#24292f';ctx.fillText(tk.t,x0+padX+tk.x,top+(i-from)*lh);}}};
  const capacity=bottom-M;
  const total=hh+rows.length*lh+padB;
  if(total>bottom-y&&y>M&&(total<=capacity*.92||bottom-y<hh+3*lh+padB+R)){await finish();newPage();}
  let i=0,first=true;
  while(i<rows.length){
   const top=first?hh:topCont;
   const availRows=Math.floor((bottom-y-top-padB)/lh);
   const remaining=rows.length-i;
   let k;
   if(remaining<=availRows)k=remaining;
   else{k=Math.max(1,availRows);if(remaining-k===1&&k>1)k--;}
   const last=i+k>=rows.length;
   const h=top+k*lh+(last?padB:5);
   rect(y,h,first?R:0,last?R:0);
   if(first)header(y);
   paintRows(i,i+k,y+top);
   y+=h;i+=k;
   if(!last){await finish();newPage();first=false;}
   first=false;
  }
  y+=GAP;
  if(renderStats)renderStats.code=(renderStats.code||0)+1;
 }
 async function walk(n,indent=0){if(n.nodeType===3){if(n.nodeValue.trim())await paragraph(runs(n,base),base,indent);return;}if(n.nodeType!==1)return;const t=n.tagName;if(['SCRIPT','STYLE','BUTTON','IFRAME','OBJECT','LINK'].includes(t))return;if(t==='IMG'){await image(n,indent);return;}if(n.matches('[data-archive-layout]')){if(await nativeBlock(n,indent))return;if(renderStats)renderStats.layoutFallback=(renderStats.layoutFallback||0)+1;}if(t==='TABLE'){if(n.querySelector('img:not([data-archive-display="inline"])')&&await nativeBlock(n,indent))return;await table(n,indent);return;}if(t==='HR'){await room(8);ctx.strokeStyle='#ccd6cf';ctx.beginPath();ctx.moveTo(M+indent,y);ctx.lineTo(W-M,y);ctx.stroke();y+=8;return;}if(t==='UL'||t==='OL'){if(n.querySelector('img:not([data-archive-display="inline"])')&&await nativeBlock(n,indent))return;let i=0;for(const li of n.children){i++;const prefix=t==='OL'?i+'. ':'• ';const inline=[...li.childNodes].filter(c=>!['UL','OL'].includes(c.tagName)).flatMap(c=>runs(c,base));await paragraph([{text:prefix,st:base},...inline],base,indent+10);for(const pic of li.querySelectorAll('img'))if(!isInlineMath(pic)&&(!pic.closest('li')||pic.closest('li')===li))await image(pic,indent+20);for(const ch of li.children)if(['UL','OL'].includes(ch.tagName))await walk(ch,indent+20);}return;}if(t==='PRE'){await codeBlock(n,indent);return;}if(t==='HEADER' && n.parentElement?.tagName==='ARTICLE'){const user=n.parentElement.classList.contains('user-message');const unknown=n.parentElement.classList.contains('unclassified');const st={size:font*1.1,bold:true,color:unknown?'#475569':user?'#24538c':'#226b55'};const h=st.size*1.7;await room(h+font*1.5);ctx.fillStyle=unknown?'#f1f5f9':user?'#e6effc':'#e8f4ed';ctx.fillRect(M+indent,y,W-2*M-indent,h);ctx.fillStyle=st.color;ctx.fillRect(M+indent,y,3,h);paint(wrap(runs(n,st),W-2*M-indent-16)[0],M+indent+8,y+3,st.size*1.5);y+=h+6;return;}if(/^H[1-6]$/.test(t)||t==='HEADER'){const st={size:t==='HEADER'?font*.85:font*({H1:1.65,H2:1.35,H3:1.18}[t]||1.05),bold:true,color:t==='HEADER'?'#226b55':'#18212d'};await room(st.size*1.5+font*1.5);await paragraph(runs(n,st),st,indent, false,5);return;}if(t==='ARTICLE'){await walk(doc.createElement('hr'),indent);}const block=new Set(['DIV','ARTICLE','SECTION','P','H1','H2','H3','H4','H5','H6','UL','OL','TABLE','PRE','BLOCKQUOTE','HR','IMG','HEADER','DL']);if(t==='BLOCKQUOTE')indent+=10;let pending=[];async function flush(){if(pending.some(r=>r.math||r.text.trim()))await paragraph(pending,base,indent);pending=[];}for(const c of n.childNodes){if(!isInlineMath(c)&&(block.has(c.tagName)||hasBlockImage(c))){await flush();await walk(c,indent);}else pending.push(...runs(c,base));}await flush();}
 newPage();await walk(doc.body);await finish();
 // PDF 1.4, binary-safe object offsets and one JPEG XObject per page.
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let pos=0;const add=b=>{if(typeof b==='string')b=encoder.encode(b);chunks.push(b);pos+=b.length;};const obj=(id,body)=>{offsets[id]=pos;add(id+' 0 obj\n');add(body);add('\nendobj\n');};const stream=(id,dict,bytes)=>{offsets[id]=pos;add(id+' 0 obj\n<< '+dict+' /Length '+bytes.length+' >>\nstream\n');add(bytes);add('\nendstream\nendobj\n');};add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');for(let i=0;i<pages.length;i++){const p=3+i*3;obj(p,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im ${p+1} 0 R >> >> /Contents ${p+2} 0 R >>`);stream(p+1,`/Type /XObject /Subtype /Image /Width ${W*S} /Height ${H*S} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,pages[i]);stream(p+2,'',encoder.encode(`q ${W} 0 0 ${H} 0 0 cm /Im Do Q`));}const start=pos;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(const off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n');add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);return new Blob(chunks,{type:'application/pdf'});
}
