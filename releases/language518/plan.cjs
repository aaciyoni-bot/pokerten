// To regenerate the source-position map for the pinned public interfaces, run with Acorn 8.
// Only the text branches of expressions in render calls are eligible. IDs, input values,
// game moves, chat strings, names, server payloads and conditional tests remain untouched.
const fs=require('node:fs'),crypto=require('node:crypto');
const acorn=require('acorn');
const read=f=>fs.readFileSync(f,'utf8');
const words=JSON.parse(read('messages.json'));
const seen=new Set(), all={}, miss={}, guarded=new Set(['Lobby music','Sound volume','Delete table','Edit table settings']);
function compile(file){
 const s=read('ui/'+file), html=file.endsWith('html'),base=html?s.lastIndexOf('<script>')+8:0;
 const code=s.slice(base,html?s.lastIndexOf('</script>'):s.length);
 const tree=acorn.parse(code,{ecmaVersion:'latest',sourceType:'script'});
 const spots=new Map(), isAuth=file.includes('poker-auth');
 const tag=x=>x?.name||x?.value||x?.property?.name;
 function scan(n,kind){
   if(!n) return;
   if (n.type==='Literal'&&typeof n.value==='string'){
     const k=n.value.trim();
     if(!k || k.length>440|| guarded.has(k)&&kind==='aria-label') return;
     if(Object.hasOwn(words,k)){
       spots.set(base+n.start,base+n.end);seen.add(k);
     } else if(/[a-zA-Z]{2}/.test(k)&&file!=='android.html') miss[k]=(miss[k]||0)+1;
   } else if(n.type==='ConditionalExpression'){scan(n.consequent,kind);scan(n.alternate,kind)}
   else if(n.type==='LogicalExpression'){scan(n.right,kind)}
   else if(n.type==='BinaryExpression'&&n.operator==='+'){scan(n.left,kind);scan(n.right,kind)}
 }
 function walk(n){
   if(!n||typeof n!=='object')return;
   if(Array.isArray(n)){for(const v of n)walk(v);return}
   if(n.type==='CallExpression'){
     const a=n.arguments, f=tag(n.callee);
     if(['createElement','h','wH'].includes(f)){
       if(a[0]?.type==='Literal'||tag(a[0])==='Fragment'){
         for(const child of a.slice(2)) scan(child,'text');
         for(const p of a[1]?.properties||[]){
           const k=tag(p.key);
           if(['title','aria-label','placeholder','alt'].includes(k))scan(p.value,k);
         }
       }
     }
     if(['setStatus','showToast','alert','confirm','setGErr','setError','setNotice','setMessage','notify','btn','button','field','label','setArchiveError','tell','setToast'].includes(f))scan(a[0],'text');
     if(f==='action'&&tag(a[0])?.startsWith?.('fa-'))scan(a[1],'text');
     if(f==='stat'&&file.includes('poker-unions'))scan(a[1],'text');
   }
   if(n.type==='ReturnStatement'&&isAuth)scan(n.argument,'text');
   if(n.type==='VariableDeclarator'&&['casinoLabel','statusText','msg','title','outcome','tableStakes','caption','errorText','instruction','prompt','hint','note','message','intro'].includes(n.id?.name)&&n.init?.type!=='Literal' || (n.type==='VariableDeclarator'&&n.id?.name==='label'&&n.init?.value==='OPEN GIFT'))scan(n.init,'text');
   if(n.type==='VariableDeclarator'&&['status','action','result'].includes(n.id?.name)&&/Closing|Tournament winner|Preview result|Watch table|Waiting for an opponent|WORLD chips added/.test(code.slice(n.start,n.end)))scan(n.init,'text');
   if(n.type==='CallExpression'){
    const f=tag(n.callee);
    if(['fact','group','setNotice','setAlert','setErr','showError','setFailure','setAuthError','setErrorText','setAuthMessage'].includes(f))scan(n.arguments[0],'text');
    if(f==='group')for(const p of n.arguments[2]?.elements||[])scan(p.elements?.[1],'text');
    if(f==='btn'||tag(n.arguments[0])==='EmptyState')for(const p of n.arguments[f==='btn'?2:1]?.properties||[])if(['title','aria-label','sub'].includes(tag(p.key)))scan(p.value,'text');
   }
   if(n.type==='CallExpression'&&tag(n.callee)==='btn'&&n.arguments[0]?.type==='ArrayExpression') for(const part of n.arguments[0].elements)scan(part,'text');
   if(n.type==='MemberExpression'&&n.object.type==='ObjectExpression'&&n.property?.name==='state')
     for(const p of n.object.properties)scan(p.value,'text');
   for(const c of Object.values(n))if(c&&typeof c==='object')walk(c);
 }
 walk(tree);
 let pos=0,offset=0;
 function utf8(p){offset+=Buffer.byteLength(s.slice(pos,p));pos=p;return offset}
 const nodes=[...spots].sort((a,b)=>a[0]-b[0]).map(([a,b])=>[utf8(a),utf8(b)]);
 all[file]={sha256:crypto.createHash('sha256').update(s).digest('hex'),nodes};
 console.log(file,nodes.length);
}
['index.html','android.html',...['poker-auth','poker-auth-481','poker-unions','wallet-requests','club-ui'].map(n=>'assets/js/'+n+'.js')].forEach(compile);
fs.writeFileSync('plan.json',JSON.stringify(all));
console.log(seen.size,Object.keys(words).length);
console.log("Unmatched",Object.keys(words).filter(s=>!seen.has(s)).join('|'));
console.log("Most frequent other literals",Object.entries(miss).filter(([k,v])=>v>1).sort((a,b)=>b[1]-a[1]).slice(0,90).map(r=>r.join(':')).join('|'));
