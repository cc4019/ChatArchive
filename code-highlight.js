'use strict';
// Small local syntax highlighter for the PDF renderer. No dependencies, no network.
// highlightCode(code, lang) -> {label, lines:[[{t,c}]]}; c is a colour string or null (default dark text).
(function(root){
 const C={kw:'#6f42c1',str:'#22863a',op:'#d73a49',com:'#6a737d',num:'#005cc5'};
 const FAMILY={bash:'sh',sh:'sh',shell:'sh',zsh:'sh',console:'sh',terminal:'sh','shell-session':'sh',shellsession:'sh',fish:'sh',powershell:'sh',ps1:'sh',
  json:'json',jsonc:'json',json5:'json',python:'py',py:'py',python3:'py',
  javascript:'c',js:'c',jsx:'c',typescript:'c',ts:'c',tsx:'c',java:'c',c:'c',cpp:'c','c++':'c',csharp:'c','c#':'c',cs:'c',go:'c',golang:'c',rust:'c',rs:'c',swift:'c',kotlin:'c',php:'c',scala:'c',dart:'c',
  yaml:'conf',yml:'conf',toml:'conf',ini:'conf',dockerfile:'conf',sql:'sql',diff:'diff',patch:'diff',html:'html',xml:'html',svg:'html',css:'css',scss:'css'};
 const LABELS={bash:'Bash',sh:'Shell',shell:'Shell',zsh:'Zsh',console:'Console',js:'JavaScript',javascript:'JavaScript',jsx:'JSX',ts:'TypeScript',typescript:'TypeScript',tsx:'TSX',py:'Python',python:'Python',python3:'Python',json:'JSON',jsonc:'JSON',yaml:'YAML',yml:'YAML',toml:'TOML',ini:'INI',sql:'SQL',html:'HTML',xml:'XML',svg:'SVG',css:'CSS',scss:'SCSS',cpp:'C++','c++':'C++',c:'C',csharp:'C#','c#':'C#',cs:'C#',go:'Go',golang:'Go',rust:'Rust',rs:'Rust',java:'Java',php:'PHP',swift:'Swift',kotlin:'Kotlin',diff:'Diff',patch:'Diff',dockerfile:'Dockerfile',powershell:'PowerShell',ps1:'PowerShell',text:'Text',plaintext:'Text',txt:'Text',md:'Markdown',markdown:'Markdown',latex:'LaTeX',tex:'LaTeX',r:'R',ruby:'Ruby',rb:'Ruby',perl:'Perl',lua:'Lua',makefile:'Makefile',gitignore:'Gitignore',mermaid:'Mermaid',graphql:'GraphQL'};
 const KW={
  sh:'if then else elif fi for while until do done case esac in function select time export local readonly declare unset return exit break continue source alias set shift trap eval exec',
  py:'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None self print',
  c:'abstract as async await break case catch class const continue debugger default delete do else enum export extends false final finally for from function go goto if implements import in instanceof interface let map new nil null of package private protected public return static struct super switch this throw throws true try type typeof undefined var void while with yield fn pub mod use impl trait match mut where chan defer range int string bool float double long char namespace using readonly override val fun',
  sql:'select from where and or not insert into values update set delete create table alter drop index join left right inner outer on group by order having limit offset as distinct union all null is in like between case when then else end primary key foreign references default unique count sum avg min max',
  conf:'true false null yes no on off FROM RUN CMD COPY ADD ENV ARG WORKDIR EXPOSE ENTRYPOINT VOLUME USER LABEL',
  css:'important'
 };
 const SETS={};for(const k in KW)SETS[k]=new Set(KW[k].split(/\s+/));
 const CMD_AFTER=new Set(['if','then','else','elif','do','while','until','!','sudo','time','exec','xargs','nohup','env','command','watch','&&','||','|',';','(','{','eval']);
 const NOT_CMD_AFTER=new Set(['for','in','case','function','select','export','local','readonly','declare','unset','alias','source','set','return','exit','shift','break','continue','trap']);

 function family(lang){return FAMILY[String(lang||'').toLowerCase()]||null;}
 function labelFor(lang){const l=String(lang||'').toLowerCase().trim();if(!l)return 'Text';return LABELS[l]||l.charAt(0).toUpperCase()+l.slice(1);}

 // Returns a flat token list [{t,c}] (tokens may contain \n) which is then split into lines.
 function tokenize(code,fam){
  const out=[];const push=(t,c)=>{if(t)out.push({t,c:c||null});};
  if(!fam)return [{t:code,c:null}];
  if(fam==='diff'){
   for(const l of code.split('\n')){out.push({t:l,c:/^\+(?!\+\+)/.test(l)?C.str:/^-(?!--)/.test(l)?C.op:/^@@/.test(l)?C.kw:/^(diff|index|\+\+\+|---)/.test(l)?C.com:null},{t:'\n',c:null});}
   out.pop();return out;
  }
  let re,kw=SETS[fam]||new Set();
  if(fam==='sh')re=/(#[^\n]*)|("(?:\\[\s\S]|[^"\\])*"?|'[^']*'?|`[^`]*`?)|(\\\n)|(\n)|([ \t]+)|(\d*>>?&?\d*|&>>?|<<<?-?|\|\||&&|\||;|<|\(|\)|\{|\})|(\$\{[^}\n]*\}?|\$\(|\$[A-Za-z_]\w*|\$[#?!@*$0-9])|([^\s|&;<>(){}'"`$\\#][^\s|&;<>(){}'"`$\\]*|#|\$|\\[\s\S]?|[\s\S])/y;
  else if(fam==='json')re=/("(?:\\.|[^"\\\n])*"(?=\s*:))|("(?:\\.|[^"\\\n])*"?)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\btrue\b|\bfalse\b|\bnull\b)|(\/\/[^\n]*)|([\s\S])/y;
  else if(fam==='html')re=/(<!--[\s\S]*?(?:-->|$))|(<\/?[A-Za-z][\w:-]*)|("[^"]*"|'[^']*')|([A-Za-z_:][\w:.-]*(?==))|(\/?>)|([\s\S])/y;
  else if(fam==='css')re=/(\/\*[\s\S]*?(?:\*\/|$))|("[^"]*"|'[^']*')|([.#]?[A-Za-z_-][\w-]*(?=[^{};]*\{))|([A-Za-z-]+(?=\s*:))|(-?\d+(?:\.\d+)?[a-z%]*|#[0-9a-fA-F]{3,8}\b)|([\s\S])/y;
  else re=new RegExp('('+(fam==='py'||fam==='conf'?'#[^\\n]*':fam==='sql'?'--[^\\n]*':'\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)')+')|("""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)|"(?:\\\\.|[^"\\\\\\n])*"?|\'(?:\\\\.|[^\'\\\\\\n])*\'?|`(?:\\\\[\\s\\S]|[^`\\\\])*`?)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_$][\\w$]*)|(=>|[=!<>]=?=?|&&|\\|\\||[+\\-*/%^&|~?]+|:=)|([\\s\\S])','y');
  let pos=0,cmd=true,afterCont=false,keyCmd=false;
  while(pos<code.length){
   re.lastIndex=pos;const m=re.exec(code);if(!m){push(code.slice(pos));break;}pos=re.lastIndex>pos?re.lastIndex:pos+1;
   const tok=m[0];
   if(fam==='sh'){
    if(m[1])push(tok,C.com);
    else if(m[2]){push(tok,C.str);}
    else if(m[3]){push(tok);afterCont=true;continue;}
    else if(m[4]){push(tok);if(!afterCont)cmd=true;afterCont=false;continue;}
    else if(m[5]){push(tok);continue;}
    else if(m[6]){push(tok,/^[(){}]$/.test(tok)?null:C.op);if(tok==='|'||tok==='||'||tok==='&&'||tok===';'||tok==='('||tok==='{')cmd=true;}
    else if(m[7]){push(tok);if(tok==='$(')cmd=true;}
    else{
     const w=tok;
     if(cmd&&/^[A-Za-z_]\w*=/.test(w)){push(w);}
     else if(cmd){push(w,C.kw);cmd=CMD_AFTER.has(w)||(kw.has(w)&&!NOT_CMD_AFTER.has(w)&&/^(fi|done|esac)$/.test(w)===false&&['if','then','else','elif','do','while','until','time'].includes(w));}
     else if(kw.has(w)&&/^(then|do|else|elif|fi|done|esac|in)$/.test(w)){push(w,C.kw);cmd=/^(then|do|else|elif)$/.test(w);}
     else{push(w);}
    }
    afterCont=false;
    if(m[1]||m[2]||m[7]){if(m[2]&&cmd&&false)cmd=false;}
    continue;
   }
   if(fam==='json'){push(tok,m[1]?C.kw:m[2]?C.str:m[3]?C.num:m[4]?C.kw:m[5]?C.com:null);continue;}
   if(fam==='html'){push(tok,m[1]?C.com:m[2]?C.kw:m[3]?C.str:m[4]?C.num:m[5]?C.kw:null);continue;}
   if(fam==='css'){push(tok,m[1]?C.com:m[2]?C.str:m[3]?C.kw:m[4]?C.num:m[5]?C.num:null);continue;}
   // generic families
   if(m[1])push(tok,C.com);else if(m[2])push(tok,C.str);else if(m[3])push(tok,C.num);
   else if(m[4]){push(tok,kw.has(fam==='sql'?tok.toLowerCase():tok)?C.kw:null);}
   else if(m[5])push(tok,C.op);else push(tok);
  }
  return out;
 }
 function highlightCode(code,lang){
  const fam=family(lang);const text=String(code||'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/\n+$/,'');
  const toks=tokenize(text,fam);const lines=[[]];
  for(const tk of toks){const parts=tk.t.split('\n');parts.forEach((p,i)=>{if(i>0)lines.push([]);if(p)lines[lines.length-1].push({t:p,c:tk.c});});}
  return {label:labelFor(lang),lines};
 }
 root.highlightCode=highlightCode;
})(typeof window!=='undefined'?window:globalThis);
