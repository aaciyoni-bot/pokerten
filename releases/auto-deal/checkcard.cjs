'use strict';
// Test the exact WORLD card room shipped inside index.html. No Firebase or browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2],'utf8');
const code=source.slice(source.indexOf('function PrivateDiscards495('),source.indexOf('function SeatReturnCard('));
assert.match(code,/function WorldCardRoom491\(/);
function client() {
 let now=100000,token=0,cursor,tree;
 const state=[],tasks=new Map(),events=new Map(),calls=[];
 const React={
  createElement(type,props,...children){return {type,props:props||{},children:children.flat(Infinity)}},
  useState(value){const key=cursor++;if(!(key in state))state[key]=value;return [state[key],v=>{state[key]=typeof v==='function'?v(state[key]):v}]},
  useRef(current){const key=cursor++;return state[key]||={current}},
  useMemo(fn){return fn()},
  useEffect(fn,deps){
   const key=cursor++,prev=state[key];
   if(prev&&prev.deps.length===deps.length&&deps.every((v,i)=>Object.is(v,prev.deps[i])))return;
   prev?.cleanup?.();state[key]={deps,cleanup:fn()};
  }
 };
 const document={hidden:false,addEventListener:(k,cb)=>events.set(k,cb),removeEventListener:(k,cb)=>{if(events.get(k)===cb)events.delete(k)}};
 const c=vm.createContext({React,document,Date:{now:()=>now},setTimeout:(fn,ms)=>{tasks.set(++token,{fn,due:now+ms});return token},
  clearTimeout:id=>tasks.delete(id),WBrand:()=>null,avatarUrl:()=>'',PCard:()=>null});
 vm.runInContext(code,c);
 function render(t,props={}) {
  cursor=0;
  tree=c.WorldCardRoom491({uid:'user',seatId:'seat',busy:false,notice:'',now,t,...props,send:(op,arg)=>calls.push({op,...arg})});
  const buttons=[];
  function visit(node){if(!node||typeof node!=='object')return;if(node.type==='button')buttons.push(node.children.join(''));node.children?.forEach(visit)}
  visit(tree);
  assert(!buttons.some(s=>/ready|next hand/i.test(s)), 'manual start control');
 }
 function advance(ms){
  now+=ms;
  for(const [id,{fn,due}] of [...tasks])if(due<=now){tasks.delete(id);fn()}
 }
 return {render,calls,advance,hidden(value){document.hidden=value;events.get('visibilitychange')?.()},clock:()=>now};
}
function checks(){
 for(const game of ['DURAK','OFC']){
  const hero={id:'seat',me:true,stack:100,ready:false};
  const t={players:[hero],game,phase:'idle',version:'v1',ready:true,buyIn:100};
  const ack={...t,players:[{...hero,ready:true}]};
  const p=client();
  p.render(t);p.advance(249);assert.equal(p.calls.length,0);p.advance(1);
  assert.deepEqual(p.calls,[{op:'table',seatId:'seat',action:'ready',version:'v1'}]);
  // A network failure preserves the same version. Limit requests until the next retry.
  p.render(t,{busy:true});p.advance(100);p.render(t,{notice:'Connection lost'});p.advance(1399);assert.equal(p.calls.length,1);
  p.advance(1);assert.equal(p.calls.length,2);
  p.render(ack);p.advance(61000);assert.equal(p.calls.length,2);
  p.render(t);p.advance(250);assert.equal(p.calls.length,3);
  // Rejoin, hidden screen, pause, insufficient funds, no local player, or explicitly sitting out.
  const q=client();
  q.render(t);q.hidden(true);q.advance(10000);assert.equal(q.calls.length,0);
  q.hidden(false);q.render(t,{paused:true});q.advance(5000);assert.equal(q.calls.length,0);
  q.render({...t,version:'v2'},{seatId:'replacement'});q.advance(250);
  assert.equal(q.calls.length,1);assert.equal(q.calls[0].version,'v2');assert.equal(q.calls[0].seatId,'replacement');
  for(const blocked of [{ready:false},{players:[]},{players:[{...hero,sitOut:true}]},{players:[{...hero,stack:0}]},{phase:'card'}]){
   q.render({...t,...blocked});q.advance(20000);assert.equal(q.calls.length,1);
  }
  const result=game==='OFC'?{rows:[{id:'seat',pts:4}]}:{winners:['Hero']};
  const r=client(),show={...t,results:result};
  r.render(show);r.advance(2000);r.render({...show});r.advance(2000);
  r.render({...show,version:'opponent-confirmed'});r.advance(1199);assert.equal(r.calls.length,0);
  r.advance(1);assert.equal(r.calls.length,1);assert.equal(r.calls[0].version,'opponent-confirmed');
  r.render({...show,handId:'server-managed'});r.advance(65000);assert.equal(r.calls.length,1);
 }
 console.log('WORLD Durak and OFC passed auto-start, same-version retries and expiry, seat change, visibility and review checks.');
}
module.exports=client;
if(require.main===module)checks();
