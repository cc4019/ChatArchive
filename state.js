// Read only the current route's already-loaded state, on explicit export.
function readConversationState() {
 const id=location.pathname.match(/\/c\/([^/]+)/)?.[1];
 if(!id) return null;
 const queue=[window.__reactRouterDataRouter?.state?.loaderData,window.__reactRouterContext?.state?.loaderData,window.__reactRouterContext?.loaderData,window.__reactRouterContext];
 const seen=new WeakSet(); let steps=0;
 while(queue.length && steps++<30000){
  const obj=queue.pop(); if(!obj||typeof obj!=='object'||seen.has(obj))continue;seen.add(obj);
  const map=obj.mapping, current=obj.current_node;
  if(map&&typeof map==='object'&&typeof current==='string'&&map[current]&&[obj.conversation_id,obj.id].includes(id)){
   const messages=[],visited=new Set();let key=current, unsupported=0;
   while(key){if(visited.has(key)||!map[key])return null;visited.add(key);const node=map[key],m=node.message;key=node.parent;
    if(!m||m.metadata?.is_visually_hidden_from_conversation||!['user','assistant'].includes(m.author?.role)|| (m.author.role==='assistant'&&m.recipient&&m.recipient!=='all'))continue;
    if(m.content?.content_type!=='text'&&m.content?.content_type!=='multimodal_text'){unsupported++;continue;}
    const parts=(m.content.parts||[]).map(p=>typeof p==='string'?p:(unsupported++,'[Unsupported attachment]'));
    if(parts.join('').trim())messages.push({role:m.author.role,text:parts.join('\n'),id:m.id});
   }
   if(messages.length)return {id,title:typeof obj.title==='string'?obj.title:'',messages:messages.reverse(),unsupported};
  }
  for(const k of Object.keys(obj)){if(['mapping','messages','accessToken','session','user','auth','token'].includes(k))continue;const d=Object.getOwnPropertyDescriptor(obj,k);if(d&&'value'in d&&d.value&&typeof d.value==='object')queue.push(d.value);}
 }
 return null;
}
