'use strict';
// Runs only on explicit user action, in Chrome's isolated world.
globalThis.chatArchiveExport = async function(options) {
 try {
  if (!['https://chatgpt.com','https://chat.openai.com'].includes(location.origin)) throw Error('Unsupported page.');
  const allowed = new Set('p div span h1 h2 h3 h4 h5 h6 strong b em i s del blockquote pre code ul ol li table thead tbody tfoot tr th td hr br a img sup sub dl dt dd'.split(' '));
  const excluded = 'nav,aside,footer,[contenteditable="true"],button,svg,canvas,iframe,script,style,form,input,textarea,video,audio,[role="button"],[aria-hidden="true"],.sr-only';
  let omitted = !!options.snapshot?.contentReport?.unpositionedImages;
  const imageStats={detected:0,embedded:0,failures:{...(options.snapshot?.imageRecovery||{})}};
  const failImage=k=>{imageStats.failures[k]=(imageStats.failures[k]||0)+1;};
  const imageDeadline=Date.now()+18000;
  const imageCache=new Map();
  const visualStats={detected:0,embedded:0};
  const fidelity={renderedMessages:0,unavailableBlocks:0,domImageCandidates:0,structuredImageRefs:0,fallbackMessages:0,skippedEmpty:0,unpositionedImages:options.snapshot?.contentReport?.unpositionedImages||0,unpositionedVisuals:0};
  let capturedBytes=0;
  const reserve=data=>{if(!data||capturedBytes+data.length>24000000)return null;capturedBytes+=data.length;return data;};
  const validData=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,/i.test(s);
  const makeImage=(src,alt,kind='image')=>{const im=document.createElement('img');im.src=src;im.alt=alt||'Conversation image';im.dataset.archiveKind=kind;return im;};
  const missingImage=()=>{omitted=true;return document.createTextNode('[Image unavailable for offline export]');};
  const rasterize=(source,w,h)=>{if(!w||!h)return null;const c=document.createElement('canvas');const scale=Math.min(1,1800/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);return reserve(c.toDataURL('image/png'));};
  async function fetchImage(ref){
   if(validData(ref))return reserve(ref);
   let u;try{u=new URL(ref,location.href);}catch{return null;}
   const local=u.origin===location.origin;
   const allowedHost=local||/(^|\.)(oaiusercontent\.com|oaistatic\.com|images\.openai\.com|cdn\.openai\.com)$/.test(u.hostname);
   if((u.protocol!=='https:'&&!(u.protocol==='blob:'&&local))||!allowedHost||u.username||u.password)return null;
   if(imageCache.has(u.href))return imageCache.get(u.href);
   const job=(async()=>{const remaining=Math.min(3500,imageDeadline-Date.now());if(remaining<=0){failImage('time budget');return null;}const c=new AbortController(),timer=setTimeout(()=>c.abort(),remaining);try{
    const r=await fetch(u.href,{credentials:local?'include':'omit',redirect:'follow',signal:c.signal,referrerPolicy:'no-referrer'});
    if(!r.ok){failImage('HTTP '+r.status);return null;}
    if(!/^image\/(png|jpeg|webp|gif|bmp|avif)(?:;|$)/i.test(r.headers.get('content-type')||'')){failImage('not an image response');return null;}
    if(Number(r.headers.get('content-length'))>12000000){failImage('size limit');return null;}
    const blob=await r.blob();if(blob.size>12000000){failImage('size limit');return null;}
    const bitmap=await createImageBitmap(blob);try{return rasterize(bitmap,bitmap.width,bitmap.height);}finally{bitmap.close();}
   }catch{failImage('network or CORS');return null;}finally{clearTimeout(timer);}})();imageCache.set(u.href,job);return job;
  }
  const normalizedId=v=>{if(typeof v!=='string')return null;const m=v.match(/file[-_]([A-Za-z0-9]{8,})/)||v.match(/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})/i);return m?m[1].replace(/-/g,'').toLowerCase():null;};
  async function captureImage(n){
   if(!n.complete){try{await Promise.race([n.decode(),new Promise(r=>setTimeout(r,900))]);}catch{}}
   try{if(n.complete&&n.naturalWidth){const data=rasterize(n,n.naturalWidth,n.naturalHeight);if(data)return data;}}catch{}
   const ref=n.currentSrc||n.getAttribute('src')||n.getAttribute('data-src');
   if(ref){const data=await fetchImage(ref);if(data)return data;}
   failImage('DOM image unavailable');return null;
  }
  // Only rasterize self-contained, static SVG shapes and chart canvases. Never execute SVG scripts or foreignObject content.
  const isStaticVisual=n=>{if(!n.matches('svg,canvas')||n.closest('.katex,.katex-display,mjx-container,button,[role="button"],nav,aside,footer,[aria-hidden="true"]'))return false;const r=n.getBoundingClientRect();return r.width>=90&&r.height>=45&&(n.localName==='canvas'||n.matches('svg[role="img"],svg[data-d-component],.mermaid svg,svg.recharts-surface')||!!n.querySelector('text,path,rect,polygon,circle,line'));};
  async function captureVisual(n){try{
   if(n.localName==='canvas')return rasterize(n,n.width,n.height);
   const r=n.getBoundingClientRect();const svg=n.cloneNode(true);
   const tags=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask marker title desc use symbol pattern'.split(' ').map(x=>x.toLowerCase()));
   const attrs=new Set('xmlns viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity font-family font-size font-weight text-anchor dominant-baseline alignment-baseline letter-spacing dx dy id offset stop-color stop-opacity gradientUnits gradientTransform clip-path clip-rule mask marker-start marker-mid marker-end markerWidth markerHeight refX refY orient preserveAspectRatio href xlink:href patternUnits patternTransform'.split(' '));
   for(const e of [svg,...svg.querySelectorAll('*')]){if(!tags.has(e.localName.toLowerCase())){e.remove();continue;}for(const at of [...e.attributes]){const v=at.value;if(!attrs.has(at.name)||(/url\(/i.test(v)&&!/^url\(#[A-Za-z0-9_.:-]+\)$/.test(v))||(/href$/i.test(at.name)&&!/^#[A-Za-z0-9_.:-]+$/.test(v)))e.removeAttribute(at.name);}}
   const original=[n,...n.querySelectorAll('*')],copy=[svg,...svg.querySelectorAll('*')];
   if(n.querySelector('foreignObject,image,filter'))return null; // do not silently export incomplete diagrams
   if(original.length!==copy.length && [...n.querySelectorAll('*')].some(e=>!tags.has(e.localName.toLowerCase())&&!['title','desc','script','style'].includes(e.localName.toLowerCase())))return null;
   // Copy paint styles only when the tree has not changed, so classes from the host page do not affect the result.
   if(original.length===copy.length)for(let i=0;i<copy.length;i++){const css=getComputedStyle(original[i]);for(const k of ['fill','stroke','stroke-width','font-size','font-family','font-weight','text-anchor','opacity','fill-opacity','stroke-opacity']){const v=css.getPropertyValue(k);if(v&&!/url\(/i.test(v))copy[i].setAttribute(k,v);}}
   const vb=(svg.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);
   const vw=vb.length===4&&vb[2]>0?vb[2]:r.width,vh=vb.length===4&&vb[3]>0?vb[3]:r.height;
   const scale=Math.min(1800/Math.max(vw,vh),Math.max(1,Math.ceil(r.width)/vw)*2);
   svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width',String(Math.max(1,Math.ceil(vw*scale))));svg.setAttribute('height',String(Math.max(1,Math.ceil(vh*scale))));
   if(!svg.hasAttribute('viewBox'))svg.setAttribute('viewBox',`0 0 ${vw} ${vh}`);
   const text=new XMLSerializer().serializeToString(svg);if(text.length>1000000)return null;
   const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(text);await image.decode();return rasterize(image,image.naturalWidth,image.naturalHeight);
  }catch{return null;}}
  const clean = async n => {
   if(n.nodeType===Node.TEXT_NODE) return document.createTextNode(n.nodeValue);
   if(n.nodeType===1&&options.images&&isStaticVisual(n)){visualStats.detected++;const data=await captureVisual(n);if(data){visualStats.embedded++;return makeImage(data,'Static diagram or chart','visual');}omitted=true;return document.createTextNode('[Diagram or chart unavailable]');}
   if(n.nodeType===1&&options.images&&n.matches('button,[role="button"]')&&!n.closest('[aria-hidden="true"]')){const out=document.createDocumentFragment();for(const im of n.querySelectorAll('img')){if(im.naturalWidth<32&&im.getBoundingClientRect().width<32)continue;imageStats.detected++;const data=await captureImage(im);if(data){imageStats.embedded++;out.append(makeImage(data,im.alt));}else out.append(missingImage());}return out;}
   if(n.nodeType!==Node.ELEMENT_NODE || n.matches(excluded)){if(n.nodeType===1 && n.matches('svg,canvas,iframe,video,audio')) omitted=true; return null;}
   const tag=n.tagName.toLowerCase();
   if(n.matches('[data-d-component=\"AppBlock\"],[data-d-component=\"form\"],[data-d-component=\"radio-group\"]')){omitted=true;return null;}
   if(n.matches('.katex-display,.katex')) { const t=document.createElement(n.matches('.katex-display')?'div':'span');t.dataset.archiveMath=n.matches('.katex-display')?'display':'inline';t.textContent=n.querySelector('annotation')?.textContent || n.textContent;return t; }
   if(tag==='img') {
    if(!options.images) return null;
    imageStats.detected++;const data=await captureImage(n);if(data){imageStats.embedded++;return makeImage(data,n.alt);}return missingImage();
   }
   const out=allowed.has(tag)?document.createElement(tag):document.createDocumentFragment();
   if(out.nodeType===1&&['div','span'].includes(tag)&&n.children.length>=2&&!n.closest('pre,code')){
    const css=getComputedStyle(n);const grid=css.display==='grid'&&css.gridTemplateColumns.split(/\s+/).filter(Boolean).length>1;
    const row=css.display==='flex'&&css.flexDirection==='row'&&[...n.children].filter(c=>c.getBoundingClientRect().width>90&&(c.querySelector('img,svg,canvas')||c.textContent.trim().length>20)).length>=2;
    if(grid||row){const widths=[...n.children].filter(c=>c.getBoundingClientRect().width>0).map(c=>Math.round(c.getBoundingClientRect().width));const cols=grid?css.gridTemplateColumns.split(/\s+/).filter(v=>/^\d+(?:\.\d+)?px$/.test(v)).length:Math.min(4,widths.length);if(cols>=2&&cols<=4){out.dataset.archiveLayout='grid';out.style.display='grid';out.style.gridTemplateColumns=`repeat(${cols},minmax(0,1fr))`;out.style.gap='8px';out.style.alignItems='start';}}
   }
   if(out.nodeType===1&&['div','span'].includes(tag)&&n.parentElement){const css=getComputedStyle(n.parentElement);if(css.display==='grid'||css.display==='flex'&&css.flexDirection==='row'){out.style.minWidth='0';const own=getComputedStyle(n);if(/^rgba?\([0-9., %]+\)$/.test(own.backgroundColor)&&own.backgroundColor!=='rgba(0, 0, 0, 0)'){out.style.backgroundColor=own.backgroundColor;if(/^rgba?\([0-9., %]+\)$/.test(own.color))out.style.color=own.color;}if(n.getBoundingClientRect().width>90){out.style.padding='6px';out.style.borderRadius='6px';}}}

   if(tag==='pre'){const l=(n.querySelector('code')?.className||'').match(/language-([\w+#.-]+)/);if(l)out.dataset.lang=l[1].toLowerCase();}
   if(tag==='a'){try{const u=new URL(n.getAttribute('href'),location.href);if(['https:','http:','mailto:'].includes(u.protocol))out.setAttribute('href',u.href);}catch{}}
   if(['td','th'].includes(tag)) for(const a of ['colspan','rowspan']) {const v=Number(n.getAttribute(a));if(v>1&&v<100)out.setAttribute(a,String(v));}
   if(tag==='ol' && n.hasAttribute('start')) out.setAttribute('start',String(Number(n.getAttribute('start'))||1));
   for(const child of n.childNodes){const x=await clean(child);if(x)out.append(x);}return out;
  };
  // Prefer explicit message roles; fall back to conversation turn containers.
  const visible=e=>!e.closest('[hidden],[inert],[aria-hidden="true"],nav,aside,footer,form,header,[contenteditable="true"]') && e.getClientRects().length>0;
  const prose=[...document.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre,table,blockquote')].filter(visible);
  const counts=new Map();
  for(const e of prose) for(let n=e.parentElement;n&&n!==document.body;n=n.parentElement) counts.set(n,(counts.get(n)||0)+1);
  const mains=[...document.querySelectorAll('main,[role="main"]')].filter(visible);
  const ranked=[...counts].filter(([e,c])=>c>=2 && !e.matches('html,body')).sort((a,b)=>b[1]-a[1] || (a[0].contains(b[0])?1:b[0].contains(a[0])?-1:0));
  const bestMain=mains.sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0))[0];
  const root=bestMain && (counts.get(bestMain)||0)>=Math.max(2,prose.length*.75) ? bestMain : ranked[0]?.[0] || bestMain || document.body;
  const roots=[document];
  for(let i=0;i<roots.length;i++) for(const e of roots[i].querySelectorAll('*')) if(e.shadowRoot) roots.push(e.shadowRoot);
  const deepAll=selector=>roots.flatMap(r=>[...r.querySelectorAll(selector)]);
  const describe=e=>({tag:e.localName,attrs:[...e.attributes].map(a=>a.name),role:e.getAttribute('role'),testid:e.getAttribute('data-testid')?.replace(/[^a-zA-Z_-]/g,'#'),classes:[...e.classList].filter(x=>/^(markdown|prose|message|turn|conversation|chat|group|flex|overflow|whitespace)/i.test(x)).slice(0,8),paragraphs:counts.get(e)||0});
  const structuralReport=()=>JSON.stringify({version:'3.4.0',routeKind:location.pathname.includes('/c/')?'conversation':'other',markerCounts:Object.fromEntries(['data-turn-key','data-turn-transcript','data-conversation-role','data-local-conversation-final-assistant','data-chatgpt-selection-message-id','data-message-author-role','data-content-search-unit-key'].map(a=>[a,document.querySelectorAll('['+a+']').length])),mainCount:mains.length,shadowRoots:roots.length-1,selected:describe(root),proseCount:prose.length,paths:prose.slice(0,12).map(e=>{const path=[];for(let n=e;n&&n!==document.body&&path.length<9;n=n.parentElement)path.push(describe(n));return path;}),candidates:ranked.slice(0,12).map(([e])=>describe(e))});
  if(options.format==='diagnostic')return {ok:true,diagnostic:structuralReport()};
  const roleOf=n=>{
   if(n===root && options.scope==='page')return 'page';
   const direct=n.getAttribute('data-message-author-role')||n.getAttribute('data-conversation-role')||n.getAttribute('data-turn')||n.getAttribute('data-content-search-unit-key')?.match(/:(user|assistant)$/)?.[1]||n.getAttribute('data-markdown-text-style')?.match(/^(user|assistant)-message$/)?.[1];
   if(['user','assistant'].includes(direct))return direct;
   if(n.matches('[data-local-conversation-final-assistant],[data-chatgpt-assistant-response]'))return 'assistant';
   const child=n.querySelector('[data-message-author-role]')?.getAttribute('data-message-author-role');
   if(['user','assistant'].includes(child))return child;
   const heading=n.querySelector('[data-conversation-role],h4,h5,h6,[class*="sr-only"]')?.textContent?.trim()||'';
   if(/^(you said|you|user|你说|用户)[:：]?$/i.test(heading))return 'user';
   if(/^(chatgpt said|chatgpt|assistant|chatgpt 说|助手)[:：]?$/i.test(heading))return 'assistant';
   return null;
  };
  // Explicit role markers across the entire document, including newer content units.
  const markers='[data-message-author-role="user"],[data-message-author-role="assistant"],[data-turn="user"],[data-turn="assistant"],[data-content-search-unit-key$=":user"],[data-content-search-unit-key$=":assistant"]';
  let nodes=deepAll(markers).filter(n=>roleOf(n)&&visible(n)&&(n.textContent.trim()||n.querySelector('img,canvas,iframe')));
  // Keep outermost same-role containers; never take a container spanning both roles.
  nodes=nodes.filter(n=>!([...n.querySelectorAll(markers)].some(c=>roleOf(c)!==roleOf(n))));
  nodes=nodes.filter(n=>!nodes.some(other=>other!==n&&other.contains(n)&&roleOf(other)===roleOf(n)));
  if(!nodes.length)nodes=deepAll('[data-turn-key],[data-chatgpt-selection-message-id],[data-testid^="conversation-turn-"],article,[role="article"]').filter(n=>roleOf(n)&&visible(n));
  nodes=nodes.filter(n=>!nodes.some(other=>other!==n&&other.contains(n)&&roleOf(other)===roleOf(n)));
  // Prefer rendered DOM when it covers the structured branch; otherwise use state.
  let stateUsed=false;
  // Match only exact message IDs. Never attach pictures from an adjacent turn.
  const domById=new Map();
  for(const el of deepAll('[data-message-id],[data-chatgpt-selection-message-id],[data-dil-message-id],[data-chatgpt-search-message-ids]')){
   const ids=['data-message-id','data-chatgpt-selection-message-id','data-dil-message-id','data-chatgpt-search-message-ids'].flatMap(a=>(el.getAttribute(a)||'').match(/[0-9a-f]{8}-[0-9a-f-]{27}|[A-Za-z0-9_-]{8,}/gi)||[]);
   for(const id of ids){const list=domById.get(id)||[];list.push(el);domById.set(id,list);}
  }
  const messageByNode=new WeakMap();
  const snap=options.snapshot;
  if(options.scope!=='page' && snap?.id===location.pathname.match(/\/c\/([^/]+)/)?.[1] && Array.isArray(snap?.messages) && snap.messages.length && (options.scope==='all' || nodes.length<snap.messages.length || snap.messages.some(m=>!nodes.some(n=>roleOf(n)===m.role)) || (options.images&&snap.messages.some(m=>m.assets?.length)))){
   stateUsed=true; omitted=omitted||!!snap.unsupported;
   // Partial scopes keep the contiguous range of server messages that are currently rendered on the page.
   let list=snap.messages;
   if(options.scope==='loaded'&&domById.size){const hit=list.map((m,i)=>domById.has(m.id)?i:-1).filter(i=>i>=0);if(hit.length)list=list.slice(Math.min(...hit),Math.max(...hit)+1);}
   nodes=list.map(m=>{const el=document.createElement('div');el.setAttribute('data-message-author-role',m.role);el.dataset.archiveRaw=m.text;messageByNode.set(el,m);return el;});
  }
  if(options.scope==='all' && !stateUsed) throw Error('Full history unavailable. Choose Loaded messages only for a partial export.');
  const total=nodes.length;
  let fallback=options.scope==='page';
  if(options.scope==='all' && (!nodes.length || (options.questions && !nodes.some(n=>roleOf(n)==='user')))) throw Error('Cannot reliably distinguish both speakers. Copy diagnostics, or explicitly select Main page content (unclassified).');
  if(fallback){
   if(!prose.length)throw Error('No visible prose found.');
   if(!options.questions)throw Error('Page fallback cannot separate questions. Enable Include my questions.');
   nodes=[root];
  }else if(options.scope==='latest') nodes=nodes.filter(n=>roleOf(n)==='assistant').slice(-1);
  else if(!options.questions) nodes=nodes.filter(n=>roleOf(n)==='assistant');
  if(!nodes.length) throw Error(total?'No assistant messages match your selection.':'Message boundaries not detected. Try Main page content (fallback), or copy diagnostics.');
  const title=((stateUsed&&snap.title)||document.title||'ChatGPT conversation').replace(/\s*[-–|]\s*ChatGPT$/i,'').trim()||'ChatGPT conversation';
  const doc=document.implementation.createHTMLDocument(title);
  const meta=doc.createElement('meta');meta.setAttribute('charset','utf-8');doc.head.prepend(meta);
  const fontSize=[8,9,10,11,12,14].includes(options.fontSize)?options.fontSize:10;
  const style=doc.createElement('style');style.textContent=`*{box-sizing:border-box}body{max-width:820px;margin:36px auto;padding:0 24px;color:#202823;background:white;font:${fontSize}pt/1.45 system-ui,sans-serif}h1{line-height:1.2;font-size:1.65em}h2,h3,h4{line-height:1.3}h2{font-size:1.35em}h3{font-size:1.18em}h4,h5,h6{font-size:1.05em}p{margin:.55em 0}ul,ol{margin:.5em 0;padding-left:1.6em}article{border-top:1px solid #ccd6cf;padding:10px 0}article.user-message{background:#edf4ff;border-left:4px solid #3569aa;padding:12px}article.user-message>header{color:#24538c}article>header{font-size:1em;text-transform:uppercase;letter-spacing:1.4px;font-weight:bold;color:#226b55;margin-bottom:7px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#ececec;padding:12px 14px;border-radius:14px}pre[data-lang]::before{content:attr(data-lang);display:block;font:600 .85em system-ui,sans-serif;color:#374151;margin-bottom:6px}code{font-family:Menlo,ui-monospace,monospace;overflow-wrap:anywhere}:not(pre)>code{background:#e6e8eb;border-radius:4px;padding:.08em .35em;font-size:.92em}table{border-collapse:collapse;width:100%;font-size:.92em;table-layout:fixed}th,td{border:1px solid #ccd6cf;padding:5px;text-align:left;overflow-wrap:anywhere}img{max-width:100%;height:auto}a{color:#226b55;overflow-wrap:anywhere}blockquote{border-left:3px solid #aabdb0;margin-left:0;padding-left:15px}p{overflow-wrap:anywhere}.note{font-size:.8em;color:#68766e}.toolbar{position:sticky;top:0;background:white;padding:12px 0;border-bottom:1px solid #ddd}button{padding:9px 16px;cursor:pointer}@page{size:letter;margin:13mm}@media print{body{margin:0;padding:0;max-width:none;font-size:${fontSize}pt}.toolbar{display:none}h1,h2,h3,article>header{break-after:avoid}tr,img{break-inside:avoid}thead{display:table-header-group}pre{break-inside:auto}}`;doc.head.append(style);
  const h=doc.createElement('h1');h.textContent=title;doc.body.append(h);
  const note=doc.createElement('p');note.className='note';note.textContent=`Exported ${new Date().toLocaleDateString()} · ${stateUsed ? (snap.verified ? 'Server branch checked' : 'Application state branch; completeness unverified') : 'Loaded content only; completeness unverified'} · Interactive content may be omitted`;doc.body.append(note);
  const entries=[];
  // Small safe Markdown renderer: text nodes only, never interprets raw HTML.
  function renderMarkdown(raw,inlineImages=null){
   const out=document.createDocumentFragment();const lines=raw.split(/\r?\n/);let i=0;
   const inline=(el,t)=>{const re=/(`[^`]+`|\\\([^\n]*?\\\)|\$(?=[^$\s])[^$\n]+?\$|!?\[[^\]\n]*\]\([^\s)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g;let pos=0;for(const m of t.matchAll(re)){el.append(document.createTextNode(t.slice(pos,m.index)));const v=m[0];if(v.startsWith('\\(')||(v.startsWith('$')&&/[A-Za-z\\^_=+{}]/.test(v.slice(1,-1)))){const math=document.createElement('span');math.dataset.archiveMath='inline';math.textContent=v.startsWith('$')?v.slice(1,-1):v.slice(2,-2);el.append(math);pos=m.index+v.length;continue;}if(v.startsWith('$')){el.append(document.createTextNode(v));pos=m.index+v.length;continue;}const link=v.match(/^(!?)\[([^\]]*)\]\(([^)]+)\)$/);if(link){if(link[1]){if(options.images){imageStats.detected++;const data=inlineImages?.get(link[3]);if(data){imageStats.embedded++;el.append(makeImage(data,link[2]));}else {el.append(missingImage());}}}else{try{const u=new URL(link[3]);if(!['https:','http:','mailto:'].includes(u.protocol))throw Error();const a=document.createElement('a');a.href=u.href;a.textContent=link[2];el.append(a);}catch{el.append(document.createTextNode(link[2]));}}pos=m.index+v.length;continue;}const n=document.createElement(v.startsWith('`')?'code':v.startsWith('**')?'strong':'em');n.textContent=v.slice(v.startsWith('**')?2:1,v.startsWith('**')?-2:-1);el.append(n);pos=m.index+v.length;}el.append(document.createTextNode(t.slice(pos)));};
   const add=(tag,t)=>{const n=document.createElement(tag);inline(n,t);out.append(n);return n;};
   while(i<lines.length){const l=lines[i++];if(!l.trim())continue;
    if(/^\s*```/.test(l)){const lang=(l.match(/^\s*```+\s*([\w+#.-]*)/)||[])[1]||'';const a=[];while(i<lines.length&&!/^\s*```/.test(lines[i]))a.push(lines[i++]);if(i<lines.length)i++;const p=document.createElement('pre');if(lang)p.dataset.lang=lang.toLowerCase();p.textContent=a.join('\n');out.append(p);continue;}
    const mathStart=l.trim().match(/^(\\\[|\$\$)([\s\S]*)$/);
    if(mathStart){const close=mathStart[1]==='$$'?'$$':'\\]';let body=mathStart[2],end=body.indexOf(close),j=i;while(end<0&&j<lines.length){body+='\n'+lines[j++];end=body.indexOf(close);}if(end>=0){i=j;const el=document.createElement('div');el.dataset.archiveMath='display';el.textContent=body.slice(0,end).trim();out.append(el);const tail=body.slice(end+close.length);if(tail.trim())add('p',tail);continue;}}
    const h=l.match(/^(#{1,6})\s+(.+)$/);if(h){add('h'+h[1].length,h[2]);continue;}
    if(/^[-*_]{3,}$/.test(l.trim())){out.append(document.createElement('hr'));continue;}
    if(l.includes('|')&&i<lines.length&&/^\s*\|?[ :|-]+\|?[ :|-]*$/.test(lines[i])&&lines[i].includes('-')){i++;const table=document.createElement('table');const row=(t,tag,parent)=>{const tr=document.createElement('tr');for(const c of t.trim().replace(/^\||\|$/g,'').split('|')){const td=document.createElement(tag);inline(td,c.trim());tr.append(td);}parent.append(tr);};const head=document.createElement('thead'),body=document.createElement('tbody');row(l,'th',head);while(i<lines.length&&lines[i].includes('|')&&lines[i].trim())row(lines[i++],'td',body);table.append(head,body);out.append(table);continue;}
    const bullet=l.match(/^\s*([-+*]|\d+\.)\s+(.+)$/);if(bullet){const ordered=/\d/.test(bullet[1]);const list=document.createElement(ordered?'ol':'ul');let b=bullet;do{const li=document.createElement('li');inline(li,b[2]);list.append(li);b=lines[i]?.match(/^\s*([-+*]|\d+\.)\s+(.+)$/);if(!b||/\d/.test(b[1])!==ordered)break;i++;}while(true);out.append(list);continue;}
    if(l.startsWith('> ')){add('blockquote',l.slice(2));continue;}add('p',l);
   }return out;
  }
  // The server may contain display source rather than the rendered message.
  // Never execute source. Prefer a matching, already-rendered response; otherwise
  // omit opaque presentation blocks with an explicit placeholder, not source code.
  const layoutStart=/^\s*<(card|box|row|col|grid|flow|svg|carousel|table-row|table-section|list|pressable|AppBlock|Chart|AsyncImageGroup|AsyncImage|MapWidgetV2|WritingBlock|CodeBlock|text|title|caption|divider|spacer|icon|badge|Entity|Cite|FileCite|MemoryCite|FollowUp|button|radio-group|checkbox)\b/i;
  function cleanReferenceText(raw){
   const chunks=String(raw||'').split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g);
   return chunks.map((chunk,i)=>i%2?chunk:chunk
    .replace(/\uE200genui\uE201[\s\S]*?\uE241/g,'')
    .replace(/[\uE200-\uE2FF]?image_group[\uE200-\uE2FF]?\{[^\n]*?\}[\uE200-\uE2FF]?/g,'')
    .replace(/\uE200[^\uE201]*\uE201/g,'').replace(/\uE240[^\uE241]*\uE241/g,'')
    .replace(/<(?:Cite|FileCite|MemoryCite)\b[^<>]*?\/\s*>/gi,'')
    .replace(/[\uE200-\uE2FF]/g,'' )).join('');
  }
  function removeDisplaySource(raw){
   const lines=cleanReferenceText(raw).split(/\r?\n/);const kept=[];let fence=null,blocks=0;
   for(let i=0;i<lines.length;i++){
    const line=lines[i],fm=line.match(/^\s*(`{3,}|~{3,})/);
    if(fence){kept.push(line);if(fm&&fm[1][0]===fence[0]&&fm[1].length>=fence.length)fence=null;continue;}
    if(fm){fence=fm[1];kept.push(line);continue;}
    if(/^\s*\{@(?:body|module)\b/.test(line)){continue;}
    const start=line.match(layoutStart);if(!start){if(/^\s*\{(?:[#/:]each|[#/:]if|:else|\/each|\/if)\b/.test(line)||/^\s*<\/(?:card|box|row|col|grid|flow|svg|carousel|caption|title|text|list|grid-item)\s*>\s*$/.test(line))continue;kept.push(line);continue;}
    const tag=start[1];const token=new RegExp('<\\/?'+tag+'\\b[^<>]*?>','gi');let depth=0,end=-1;
    for(let j=i;j<lines.length;j++){
     for(const t of lines[j].matchAll(token)){if(t[0].startsWith('</'))depth--;else if(!/\/\s*>$/.test(t[0]))depth++;}
     if(depth<=0&&(j>i||/<\//.test(line)||/\/\s*>\s*$/.test(line))){end=j;break;}
    }
    // Do not swallow subsequent prose if the block is malformed or incomplete.
    if(end<0){if(/^\s*<(?:card|box|row|col|grid|flow|svg|carousel|AppBlock|Chart|AsyncImageGroup|AsyncImage)\b/i.test(line)){blocks++;kept.push('[Rendered content unavailable in offline export]');}else if(!/^\s*<[^>]+>\s*$/.test(line)){kept.push(line);}continue;}
    const tail=lines[end].match(new RegExp('</'+tag+'\\s*>\\s*(.+)$','i'))?.[1];
    if(/^(?:text|title|caption|divider|spacer|icon|badge)$/i.test(tag)){
     // Plain typographic tags carry their text; they are not diagrams.
     const inner=lines.slice(i,end+1).join('\n').replace(/<[^<>]*>/g,'').replace(/\{[#/:][^}]*\}/g,'').trim();
     if(/^divider$/i.test(tag))kept.push('---');else if(inner&&!/^(?:icon|badge|spacer)$/i.test(tag))kept.push(/^title$/i.test(tag)?'**'+inner+'**':inner);
     if(tail&&!/^(?:icon|badge|spacer|divider)$/i.test(tag))kept.push(tail);i=end;continue;
    }
    blocks++;kept.push('[Rendered content unavailable in offline export]');if(tail)kept.push(tail);i=end;
   }
   return {text:kept.join('\n'),blocks};
  }
  async function rasterizeLiteralSvg(raw){try{
   if(raw.length>500000||/<!DOCTYPE|<!ENTITY|<script|<foreignObject|\bon\w+\s*=/i.test(raw))return null;
   const parsed=new DOMParser().parseFromString(raw,'image/svg+xml'),svg=parsed.documentElement;
   if(svg.localName!=='svg'||parsed.querySelector('parsererror'))return null;
   const tags=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask marker title desc use symbol pattern'.toLowerCase().split(' '));
   const attrs=new Set('xmlns viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity font-family font-size font-weight text-anchor dominant-baseline alignment-baseline letter-spacing dx dy id offset stop-color stop-opacity gradientUnits gradientTransform clip-path clip-rule mask marker-start marker-mid marker-end markerWidth markerHeight refX refY orient preserveAspectRatio href xlink:href'.split(' '));
   for(const e of [svg,...svg.querySelectorAll('*')]){if(!tags.has(e.localName.toLowerCase()))return null;for(const a of [...e.attributes]){if(!attrs.has(a.name)||(/url\(/i.test(a.value)&&!/^url\(#[A-Za-z0-9_.:-]+\)$/.test(a.value))||(/href$/i.test(a.name)&&!/^#[A-Za-z0-9_.:-]+$/.test(a.value)))e.removeAttribute(a.name);}}
   const vb=(svg.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);const w=vb.length===4&&vb[2]>0?vb[2]:parseFloat(svg.getAttribute('width'));const h=vb.length===4&&vb[3]>0?vb[3]:parseFloat(svg.getAttribute('height'));
   if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;const scale=Math.min(2,1800/Math.max(w,h));svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width',String(Math.max(1,Math.round(w*scale))));svg.setAttribute('height',String(Math.max(1,Math.round(h*scale))));
   const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));await image.decode();return rasterize(image,image.naturalWidth,image.naturalHeight);
  }catch{return null;}}
  async function renderFallbackMarkdown(text,inlineImages){
   const out=document.createDocumentFragment();let pos=0;
   // Only convert SVG fences from the service-provided document fallback. Ordinary code remains code.
   for(const hit of text.matchAll(/^\s*```svg[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```[ \t]*$/gim)){
    out.append(renderMarkdown(text.slice(pos,hit.index),inlineImages));if(options.images){visualStats.detected++;const data=await rasterizeLiteralSvg(hit[1]);if(data){visualStats.embedded++;out.append(makeImage(data,'Static diagram','visual'));}else {omitted=true;out.append(document.createTextNode('[Static diagram unavailable]'));}}pos=hit.index+hit[0].length;
   }
   out.append(renderMarkdown(text.slice(pos),inlineImages));return out;
  }
  const normalizedText=t=>String(t||'').replace(/\s+/g,'').replace(/[`*_#>|\[\]~]/g,'').toLowerCase();
  function coversPlainText(el,text){
   const actual=normalizedText(el.innerText||el.textContent);
   const anchors=text.split(/\r?\n/).filter(l=>!l.includes('[Rendered content unavailable')&&!/^\s*```/.test(l)&&!/^\s*[|: -]+$/.test(l)).map(normalizedText).filter(l=>l.length>=12);
   return anchors.length>0&&anchors.every(a=>actual.includes(a));
  }
  function matchingBody(m,candidates,plain){
   const bodies=[...new Set(candidates.flatMap(el=>[el,...el.querySelectorAll('[data-response-body],[data-markdown-text-style],.markdown')]))].filter(el=>visible(el)&&coversPlainText(el,plain));
   return bodies.find(el=>el.querySelector('img,svg,canvas,.katex,.katex-display,mjx-container'))||null;
  }
  // ---- Rendered "generative UI" blocks (boxes, grids, cards, diagrams) -------------------------------
  // The page renders each top-level layout block as a [data-d-component] element. Those are rasterized
  // from the live DOM (computed styles inlined into an SVG foreignObject; no external resources).
  const MARKDOWN_COMPONENTS=new Set(['text','title','table','blockquote','list','code','divider','math','caption','spacer','table-row','table-cell','list-item']);
  function complexDomBlocks(cands){
   const roots=[...new Set(cands.flatMap(el=>el.matches?.('[data-dil-response]')?[el]:[...(el.querySelectorAll?.('[data-dil-response]')||[])]))];
   const root=roots[0];if(!root)return [];
   return [...root.querySelectorAll('[data-d-component]')].filter(e=>!e.parentElement.closest('[data-d-component]')&&!MARKDOWN_COMPONENTS.has(e.dataset.dComponent)&&!e.querySelector('[data-testid*="map"],canvas'));
  }
  const BLOCK_CSS='display position top left right bottom width height min-width min-height max-width max-height margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style border-top-color border-right-color border-bottom-color border-left-color border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius background-color color font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration-line text-decoration-color text-transform white-space word-break overflow-wrap flex-direction flex-wrap flex-grow flex-shrink flex-basis align-items align-self align-content justify-content justify-items justify-self gap row-gap column-gap grid-template-columns grid-template-rows grid-column-start grid-column-end grid-row-start grid-row-end grid-auto-flow grid-auto-columns grid-auto-rows box-sizing opacity overflow-x overflow-y vertical-align list-style-type list-style-position box-shadow visibility object-fit aspect-ratio fill stroke stroke-width background-clip background-origin'.split(' ');
  const SVG_CSS='fill fill-opacity stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity color font-family font-size font-weight font-style text-anchor dominant-baseline letter-spacing visibility display'.split(' ');
  const parseRgb=v=>{const r=/^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*\.?\d+%?))?\s*\)$/.exec(String(v||'').trim());if(!r)return null;let al=r[4]===undefined?1:r[4].endsWith('%')?parseFloat(r[4])/100:parseFloat(r[4]);return {r:+r[1],g:+r[2],b:+r[3],a:al};};
  const lumOf=c=>(0.2126*c.r+0.7152*c.g+0.0722*c.b)/255;
  const isNeutral=c=>Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)<26;
  // Dark-theme colour -> light-theme counterpart (hue kept). Backgrounds flip lightness; saturated text
  // colours are only darkened so that e.g. green/red status labels stay readable on white.
  const toHsl=c=>{const r=c.r/255,g=c.g/255,b=c.b/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0,s=0,l=(mx+mn)/2;if(d){s=d/(1-Math.abs(2*l-1));h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return {h,s,l};};
  const fromHsl=(h,s,l,a)=>{const q=(1-Math.abs(2*l-1))*s,x=q*(1-Math.abs((h/60)%2-1)),m=l-q/2;const [R,G,B]=h<60?[q,x,0]:h<120?[x,q,0]:h<180?[0,q,x]:h<240?[0,x,q]:h<300?[x,0,q]:[q,0,x];return `rgba(${Math.round((R+m)*255)},${Math.round((G+m)*255)},${Math.round((B+m)*255)},${a})`;};
  const invertRgb=(c,text)=>{const {h,s,l}=toHsl(c);if(text&&s>.35)return fromHsl(h,s,Math.min(l,.36),c.a);return fromHsl(h,s*.9,1-l,c.a);};
  async function rasterizeBlock(el,m,used){
   try{
    const rect=el.getBoundingClientRect(),w=Math.ceil(rect.width),h=Math.ceil(rect.height);
    if(w<20||h<10||w>2400||h>8000)return null;
    const clone=el.cloneNode(true),origs=[el,...el.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
    if(origs.length!==copies.length||origs.length>6000)return null;
    const drop=new Set(['script','style','link','iframe','object','embed','video','audio','canvas','foreignobject','noscript']);
    const assetFor=src=>(m.assets||[]).find(a=>validData(a.data)&&(a.matchKeys||[]).includes(src));
    // Effective opaque background behind a node, to convert a dark page theme to ink-friendly light colours.
    const bgCache=new Map();
    const effBg=n=>{if(!n)return {r:255,g:255,b:255,a:1};if(bgCache.has(n))return bgCache.get(n);let c=parseRgb(getComputedStyle(n).backgroundColor);const r=c&&c.a>=.9?c:effBg(n.parentElement);bgCache.set(n,r);return r;};
    const pageBg=effBg(el.parentElement),darkPage=lumOf(pageBg)<.4&&isNeutral(pageBg);
    const COLOR_PROPS=new Set(['color','fill','stroke','text-decoration-color','border-top-color','border-right-color','border-bottom-color','border-left-color']);
    const leaf=o=>!o.firstElementChild&&!(o.textContent||'').trim();
    for(let i=0;i<origs.length;i++){
     const o=origs[i],c=copies[i],tag=c.localName.toLowerCase();
     if(drop.has(tag)){c.remove();continue;}
     const inSvg=!!o.closest('svg')&&tag!=='svg';
     const cs=getComputedStyle(o);let css='';
     const sized=i===0||tag==='svg'||tag==='img'||leaf(o);
     const bgHere=effBg(o);
     for(const p of inSvg?SVG_CSS:BLOCK_CSS){
      let v=cs.getPropertyValue(p);if(!v||/url\(/i.test(v))continue;
      if(/^(?:height|min-height|min-width)$/.test(p)&&!(sized&&i!==0))continue;
      if(p==='width'&&!sized)continue;
      if(p==='height'&&i===0)continue;
      if(darkPage){
       if(p==='box-shadow'){continue;}
       if(p==='background-color'){const k=parseRgb(v);if(k&&k.a>0&&lumOf(k)<.45)v=invertRgb(k);}
       else if(COLOR_PROPS.has(p)){const k=parseRgb(v);if(k&&lumOf(bgHere)<.45)v=invertRgb(k,true);}
      }
      css+=p+':'+v+';';
     }
     for(const a of [...c.attributes]){if(/^(on|data-|aria-)/i.test(a.name)||['class','role','tabindex','href','xlink:href','srcset','loading','style','contenteditable'].includes(a.name))c.removeAttribute(a.name);}
     c.setAttribute('style',css);
     if(tag==='img'){
      const src=o.currentSrc||o.src||'';let data=null;
      if(/^data:image\//i.test(src))data=src;
      else{try{if(o.complete&&o.naturalWidth){const cv=document.createElement('canvas');cv.width=o.naturalWidth;cv.height=o.naturalHeight;cv.getContext('2d').drawImage(o,0,0);data=cv.toDataURL('image/jpeg',.92);}}catch{}}
      if(!data){const a=assetFor(src);if(a)data=a.data;}
      if(data&&darkPage&&/^data:image\/svg\+xml/i.test(data)){try{const comma=data.indexOf(',');const head=data.slice(0,comma+1);let body=data.slice(comma+1);const b64=/;base64/i.test(head);body=b64?atob(body):decodeURIComponent(body);body=body.replace(/(color\s*:\s*)(rgba?\([^)]*\))/gi,(all,pre,col)=>{const k=parseRgb(col);return k&&lumOf(k)>.55?pre+invertRgb(k,true):all;});data=head.replace(/;base64/i,'')+encodeURIComponent(body);}catch{}}
      const content=!/google\.com\/s2\/favicons|\/favicon\b/i.test(src)&&(o.naturalWidth>=48||o.getBoundingClientRect().width>=48);
      const blockImg=fidelity.imagesInBlocks||(fidelity.imagesInBlocks={detected:0,embedded:0});if(content&&options.images)blockImg.detected++;
      if(data&&(options.images||!content)){c.setAttribute('src',data);if(content)blockImg.embedded++;used.add(o);}
      else{used.add(o);c.removeAttribute('src');c.setAttribute('alt','');c.style.visibility='hidden';if(content&&options.images)failImage('image inside rendered block unavailable');}
     }
    }
    clone.style.margin='0';clone.style.width=w+'px';
    const bg=darkPage?'#ffffff':`rgb(${pageBg.r},${pageBg.g},${pageBg.b})`;
    const H=Math.ceil(h*1.35)+40; // slack: fallback fonts can wrap differently; trimmed below
    const wrap=document.createElement('div');wrap.style.cssText=`width:${w}px;background:${bg};font-family:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;`;wrap.append(clone);
    const S=Math.min(2.5,2400/w),xml=new XMLSerializer().serializeToString(wrap);
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w*S)}" height="${Math.round(H*S)}" viewBox="0 0 ${w} ${H}"><foreignObject x="0" y="0" width="${w}" height="${H}">${xml}</foreignObject></svg>`;
    if(svg.length>24000000)return null;
    const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await im.decode();
    const cv=document.createElement('canvas');cv.width=Math.round(w*S);cv.height=Math.round(H*S);const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle=bg;cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0,cv.width,cv.height);
    // Trim the empty slack below the content.
    const probe=cx.getImageData(0,0,cv.width,cv.height).data,bgc=probe.slice(0,3);let last=cv.height-1;
    rows:for(;last>0;last--){for(let x=0;x<cv.width;x+=2){const k=(last*cv.width+x)*4;if(Math.abs(probe[k]-bgc[0])+Math.abs(probe[k+1]-bgc[1])+Math.abs(probe[k+2]-bgc[2])>24)break rows;}}
    const outH=Math.min(cv.height,last+Math.round(8*S));
    const out2=document.createElement('canvas');out2.width=cv.width;out2.height=Math.max(8,outH);out2.getContext('2d').drawImage(cv,0,0);
    return reserve(out2.toDataURL('image/png'));
   }catch(e){failImage('rendered block failed');return null;}
  }
  // Find the top-level block of the rebuilt message that holds the first visible text after a DOM element.
  function nextTextTarget(el,fragment){
   const scope=el.closest('[data-response-body],[data-dil-response],[data-chatgpt-assistant-response]')||document.body;let anchor='';
   const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
   for(let t=walker.nextNode();t;t=walker.nextNode()){const pos=el.compareDocumentPosition(t);if(!(pos&Node.DOCUMENT_POSITION_FOLLOWING)||(pos&Node.DOCUMENT_POSITION_CONTAINED_BY))continue;if(t.parentElement?.closest('svg,button,script,style,canvas'))continue;const v=normalizedText(t.nodeValue);if(v.length>=12){anchor=v.slice(0,40);break;}}
    return anchor?[...fragment.childNodes].find(n=>normalizedText(n.textContent).startsWith(anchor))||[...fragment.childNodes].find(n=>normalizedText(n.textContent).includes(anchor))||null:null;
  }
  async function reconstruct(m){
   const out=document.createDocumentFragment();const candidates=domById.get(m.id)||[];
   let cleaned=(m.segments?.length?m.segments:[{text:m.text||''}]).map(seg=>typeof seg.text==='string'&&m.role==='assistant'?{...seg,...removeDisplaySource(seg.text)}:seg);
   let blockCount=cleaned.reduce((n,x)=>n+(x.blocks||0),0);
   let domPlan=false;
   {const srcList=m.sourceSegments||m.segments;
    if(m.role==='assistant'&&candidates.length&&srcList?.length){
     const srcCleaned=srcList.map(seg=>typeof seg.text==='string'?{...seg,...removeDisplaySource(seg.text)}:seg);
     const srcBlocks=srcCleaned.reduce((n,x)=>n+(x.blocks||0),0);
     const found=srcBlocks?complexDomBlocks(candidates):[];
     if(srcBlocks&&found.length===srcBlocks){
      // Replace each placeholder, in order, with the block as rendered on screen.
      let k=0;const expanded=[];
      for(const seg of srcCleaned){
       if(typeof seg.text!=='string'){expanded.push(seg);continue;}
       let pending=[];
       for(const line of seg.text.split('\n')){if(line.trim()==='[Rendered content unavailable in offline export]'&&k<found.length){if(pending.length)expanded.push({text:pending.join('\n')});pending=[];expanded.push({domBlock:found[k++]});}else pending.push(line);}
       if(pending.length)expanded.push({text:pending.join('\n')});
      }
      cleaned=expanded;blockCount=0;domPlan=true;fidelity.renderedBlocks=(fidelity.renderedBlocks||0)+found.length;
     }
    }}
   if(options.images&&!(m.assets||[]).length&&!m.inlineAssets?.length){const body=matchingBody(m,candidates,cleaned.map(x=>x.text||'').join('\n'));if(body){const rendered=await clean(body);if(rendered?.querySelector?.('img,[data-archive-math]')||rendered?.matches?.('img,[data-archive-math]')){fidelity.renderedMessages++;return rendered;}}}
   if(!domPlan&&m.role==='assistant'&&m.fallbackText&&(blockCount||!cleaned.some(x=>x.text?.trim()))){const alternative=removeDisplaySource(m.fallbackText);if(alternative.text.trim()&&!alternative.blocks){const original=cleaned.map(x=>x.text||'').join('\n');const fallback=alternative.text;const anchors=original.split(/\r?\n/).filter(l=>!l.includes('[Rendered content unavailable')&&normalizedText(l).length>=12);const covered=anchors.filter(l=>normalizedText(fallback).includes(normalizedText(l))).length; if(!anchors.length||covered>=anchors.length*.7){cleaned=[{text:fallback,fromFallback:true},...cleaned.filter(x=>x.image!=null&&!(m.assets?.[x.image]?.file&&fallback.includes(m.assets[x.image].file)))];fidelity.fallbackMessages++;if(blockCount){fidelity.unavailableBlocks+=blockCount;omitted=true;}blockCount=0;} }}
   if(blockCount){fidelity.unavailableBlocks+=blockCount;omitted=true;}
   const pictures=[...new Set(candidates.flatMap(el=>[...el.querySelectorAll('img')]))].filter(im=>!im.closest('nav,aside,footer,[aria-hidden="true"]')&&!/^(avatar|icon|profile picture|logo)$/i.test(im.alt||'')&&!/\/\/(?:www\.)?google\.com\/s2\/favicons|\/favicon\b/i.test(im.currentSrc||im.src||'')&&(!im.complete||im.naturalWidth>=32||im.getBoundingClientRect().width>=32));
   const used=new Set();const assets=m.assets||[];fidelity.domImageCandidates+=pictures.length;fidelity.structuredImageRefs+=assets.length;
   const inlineImages=new Map();
   if(options.images){for(const seg of cleaned){if(typeof seg.text!=='string')continue;let code=false;for(const line of seg.text.split(/\r?\n/)){if(/^\s*```/.test(line)){code=!code;continue;}if(code)continue;for(const hit of line.matchAll(/!\[([^\]\n]*)\]\(([^\s)]+)\)/g)){const ref=hit[2];if(inlineImages.has(ref))continue;const original=m.inlineAssets?.find(a=>a.reference===ref);if(validData(original?.data)){inlineImages.set(ref,original.data);continue;}let im=null;try{const href=new URL(ref,location.href).href;im=pictures.find(x=>!used.has(x)&&[x.currentSrc,x.src].includes(href));}catch{}if(im){used.add(im);inlineImages.set(ref,await captureImage(im));}else inlineImages.set(ref,await fetchImage(ref));}}}}
   const segments=cleaned;
   for(const seg of segments){if(seg.domBlock){visualStats.detected++;const data=await rasterizeBlock(seg.domBlock,m,used);if(data){visualStats.embedded++;out.append(makeImage(data,'Rendered block','visual'));}else{omitted=true;out.append(document.createTextNode('[Rendered block unavailable]'));}continue;}if(typeof seg.text==='string'){out.append(seg.fromFallback?await renderFallbackMarkdown(seg.text,inlineImages):renderMarkdown(seg.text,inlineImages));continue;}if(!options.images)continue;
    const asset=assets[seg.image];if(!asset)continue;imageStats.detected++;
    let data=validData(asset.data)?asset.data:null;
    const match=pictures.find(im=>!used.has(im)&&[im.currentSrc,im.src,im.getAttribute('data-file-id')].some(v=>{if(!v)return false;if(asset.file&&(v.includes(asset.file)||(normalizedId(asset.file)&&normalizedId(v)===normalizedId(asset.file))))return true;try{const u=new URL(v,location.href);return asset.matchKeys?.includes(u.href);}catch{return false;}}));
    if(match){used.add(match);if(!data)data=await captureImage(match);}
    if(pictures.length===assets.length&&!match){const im=pictures[seg.image];if(im&&!used.has(im)&&![im.currentSrc,im.src,im.getAttribute('data-file-id')].some(v=>normalizedId(v))){used.add(im);if(!data)data=await captureImage(im);}}
    if(!data&&asset.file)data=await fetchImage(location.origin+'/backend-api/estuary/content?id='+encodeURIComponent(asset.file));
    if(data){imageStats.embedded++;const pic=makeImage(data,match?.alt||asset.alt);if(asset.thumb){pic.dataset.archiveWidth='190';pic.style.maxWidth='190px';}out.append(pic);}else{failImage('structured image unavailable');out.append(missingImage());}
   }
   if(options.images){
    // If references are present, avoid appending duplicate DOM thumbnails of the same assets.
    // Self-contained SVG pictures (generated charts) exist only in the rendered DOM. Place each one before the
    // first paragraph that follows it on screen; if that text cannot be found, report it as unpositioned.
    for(const im of pictures){
     const src=im.currentSrc||im.src||'';if(used.has(im)||!/^data:image\/svg\+xml/i.test(src))continue;used.add(im);imageStats.detected++;
     let data=null;try{const svgImg=new Image();svgImg.src=src;await svgImg.decode();const w=svgImg.naturalWidth||im.naturalWidth||200,h=svgImg.naturalHeight||im.naturalHeight||150,k=Math.min(4,1800/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.drawImage(svgImg,0,0,c.width,c.height);data=reserve(c.toDataURL('image/png'));}catch{}
     if(!data){failImage('DOM svg image unavailable');omitted=true;continue;}
     const pic=makeImage(data,im.alt||'Chart');pic.dataset.archiveWidth='260';pic.style.maxWidth='260px';
     const target=nextTextTarget(im,out);
     if(target){out.insertBefore(pic,target);imageStats.embedded++;}
     else{fidelity.unpositionedImages++;omitted=true;imageStats.embedded++;const label=document.createElement('p');label.className='note';label.textContent='Chart from this message (position not verified)';out.append(label,pic);}
    }
    for(const im of pictures){if(used.has(im))continue;if(assets.length||m.inlineAssets?.length){fidelity.unpositionedImages++;omitted=true;continue;}imageStats.detected++;const data=await captureImage(im);if(data){imageStats.embedded++;const label=document.createElement('p');label.className='note';label.textContent='Image from this message (position not verified)';out.append(label,makeImage(data,im.alt));}else out.append(missingImage());}
    // Static visuals are supplementary; original text is never replaced by partial DOM content.
    // Interactive maps (WebGL) cannot be captured: say so where they appeared instead of leaving a silent gap.
    for(const map of new Set(candidates.flatMap(el=>[...el.querySelectorAll('[data-testid="businesses-map-widget"],[data-testid="chatgpt-map-canvas"]')]))){
     if(map.parentElement?.closest('[data-testid="businesses-map-widget"],[data-testid="chatgpt-map-canvas"]'))continue;
     const note=document.createElement('p');note.className='note';note.textContent='[Interactive map not included in the export]';omitted=true;fidelity.interactiveOmitted=(fidelity.interactiveOmitted||0)+1;
     const target=nextTextTarget(map,out);if(target)out.insertBefore(note,target);else out.append(note);
    }
    const visuals=[...new Set(candidates.flatMap(el=>[...el.querySelectorAll('svg,canvas')]))].filter(n=>isStaticVisual(n)&&!cleaned.some(x=>x.domBlock?.contains(n))&&!n.closest('[data-testid="businesses-map-widget"],[data-testid="chatgpt-map-canvas"]'));
    for(const visual of visuals){if(visuals.some(parent=>parent!==visual&&parent.contains(visual)))continue;visualStats.detected++;const data=await captureVisual(visual);if(data){visualStats.embedded++;const im=makeImage(data,'Static diagram or chart','visual');const markers=[...out.querySelectorAll('p')].filter(p=>p.textContent.trim()==='[Rendered content unavailable in offline export]');if(visuals.length===1&&markers.length===1){markers[0].replaceWith(im);fidelity.unavailableBlocks=Math.max(0,fidelity.unavailableBlocks-1);}else{if(visuals.length===1&&markers.length===0&&!assets.length){const label=document.createElement('p');label.className='note';label.textContent='Visual from this message (position not verified)';out.append(label,im);}else {visualStats.embedded--;fidelity.unpositionedVisuals++;omitted=true;}}}else{omitted=true;out.append(document.createTextNode('[Diagram or chart unavailable]'));}}
   }
   return out;
  }
  for(const n of nodes){const role=fallback?'Page content (unclassified)':roleOf(n)==='user'?'You — Question':'ChatGPT — Answer';const body=fallback?n:n.querySelector('[data-markdown-text-style="assistant-message"]')||n.querySelector('.markdown')||n.querySelector('[data-message-content]')||n.querySelector('.whitespace-pre-wrap')||n;const content=stateUsed?await reconstruct(messageByNode.get(n)):await clean(body);if(stateUsed&&!content.textContent.trim()&&!content.querySelector?.('img')){fidelity.skippedEmpty++;continue;}const a=doc.createElement('article');a.className=fallback?'unclassified':roleOf(n)==='user'?'user-message':'assistant-message';const label=doc.createElement('header');label.textContent=role;a.append(label);const section=doc.createElement('div');section.append(content);a.append(section);doc.body.append(a);entries.push({role,section,raw:stateUsed?messageByNode.get(n):null});}
  const markdown = n=>{if(n.nodeType===3)return n.nodeValue;if(n.nodeType!==1)return '';const tag=n.tagName.toLowerCase(),s=[...n.childNodes].map(markdown).join('');if(/^h[1-6]$/.test(tag))return '\n'+ '#'.repeat(+tag[1])+' '+s+'\n\n';if(tag==='pre'){const t=n.textContent;const fence='`'.repeat(Math.max(3,...(t.match(/`+/g)||[]).map(x=>x.length+1)));return '\n'+fence+'\n'+t+'\n'+fence+'\n\n';}if(tag==='code')return '`'+s+'`';if(['strong','b'].includes(tag))return '**'+s+'**';if(['em','i'].includes(tag))return '*'+s+'*';if(tag==='a')return n.href?'['+s+']('+n.getAttribute('href')+')':s;if(tag==='img'){return '\n\n![Image]('+n.getAttribute('src')+')\n\n';}if(tag==='li')return '\n'+(n.parentElement.tagName==='OL'?'1. ':'- ')+s.trim();if(tag==='table')return '\n'+n.outerHTML+'\n\n';if(tag==='blockquote')return '\n'+s.trim().split('\n').map(x=>'> '+x).join('\n')+'\n';if(tag==='hr')return '\n---\n';if(tag==='br')return '\n';return ['p','div','ul','ol'].includes(tag)?s+'\n\n':s;};
  const markdownEntry=e=>{if(!e.raw)return markdown(e.section).trim();const hasVisual=e.section.querySelector('img');if(!e.raw.fallbackText&&!hasVisual&&!e.raw.assets?.length&&!/!\[[^\]]*\]\(/.test(e.raw.text)&&!(e.raw.role==='assistant'&&removeDisplaySource(e.raw.text).blocks))return cleanReferenceText(e.raw.text).trim();return markdown(e.section).trim();};
  const safe=title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,100)+'-'+new Date().toISOString().slice(0,10);
  if(options.job && options.format==='md') return {ok:true,count:entries.length,omitted,imageStats,visualStats,fidelity,contentReport:snap?.contentReport,fallback,source:stateUsed?'structured state':'DOM',text:'# '+title+'\n\n'+entries.map(e=>'## '+e.role+'\n\n'+markdownEntry(e)).join('\n\n---\n\n'),filename:safe+'.md'};
  if(options.job || options.format==='pdf') return {ok:true,count:entries.length,omitted,imageStats,visualStats,fidelity,contentReport:snap?.contentReport,fallback,source:stateUsed?'structured state':'DOM',html:'<!doctype html>'+doc.documentElement.outerHTML,filename:safe+(options.format==='pdf'?'.pdf':'.html')};
  if(options.format==='print') {
   // Open a static blob document: no scripts, external resources, or opener access.
   const toolbar=doc.createElement('div');toolbar.className='toolbar';toolbar.textContent='Print / Save as PDF: press Ctrl+P (Windows) or Cmd+P (Mac), then choose Save as PDF.';doc.body.prepend(toolbar);
   const url=URL.createObjectURL(new Blob(['<!doctype html>'+doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
   const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }else{const isMd=options.format==='md';const text=isMd?'# '+title+'\n\n'+entries.map(e=>'## '+e.role+'\n\n'+markdownEntry(e)).join('\n\n---\n\n'):'<!doctype html>'+doc.documentElement.outerHTML;const url=URL.createObjectURL(new Blob([text],{type:isMd?'text/markdown;charset=utf-8':'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=safe+(isMd?'.md':'.html');a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  return {ok:true,count:entries.length,omitted,imageStats,visualStats,fidelity,contentReport:snap?.contentReport,fallback,source:stateUsed?'structured state':'DOM'};
 }catch(e){return {ok:false,error:e.message};}
};
