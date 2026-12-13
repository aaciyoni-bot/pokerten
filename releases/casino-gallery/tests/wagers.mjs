import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
const read=f=>readFileSync(new URL('../client/'+f,import.meta.url),'utf8');
const code=read('ui-values.js').replaceAll('export const ','const ')+'\n'+read('table.js').replace(/^import .*;$/gm,'')+'\n({editWager,nextPoll,transact,editing:()=>editing,me})';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const add=(n,k='ante')=>({type:'chip',value:n,key:k});
function fixture(game='ultimate'){
 const requests=[],redirects=[],app={},toast={classList:{add(){},remove(){}}},document=new EventTarget();
 document.querySelector=s=>s==='#shared-app'?app:s==='#shared-toast'?toast:null;
 let now=10000;
 const t=vm.runInNewContext(code,{URL,window:new EventTarget(),document,crypto:{randomUUID},
  location:{href:'https://example.test/casino/table.html?club=x&game='+game,replace:p=>redirects.push(p)},
  localStorage:{getItem:()=> 'off'},Date:{now:()=>now},setTimeout(){},clearTimeout(){},setInterval(){},
  clubId:'x',currentUser:async()=>true,call:(name,data)=>new Promise((resolve,reject)=>requests.push({name,data,resolve,reject}))});
 const reply=async(draft={},other={},delay=0)=>{
  const phase={game,phase:'betting',version:requests.length,serverNow:now,players:[{id:'u',seat:1,stack:2000,draft}],roundNo:0,turn:null,deadline:null,board:[],dealer:[],...other};
  now+=delay;requests.at(-1).resolve({room:phase,wallet:8000,ownId:'u'});await settle()
 };
 return {requests,redirects,app,toast,t,reply,edit:t.editWager}
}
test('instant preview, sequential coalescing, explicit Ready after confirmation, no double charge',async()=>{
 const {requests,app,t,reply,edit}=fixture();await settle();
 assert.equal(requests[0].name,'pkCasinoBetaGame');await reply({ante:0,trips:0});
 for(let i=0;i<6;i++)edit(add(1));
 assert.match(app.innerHTML,/Opening wager[^<]*<\/span><strong>12/);
 assert.equal(t.me().draft.ante,0);
 edit({type:'ready'});edit({type:'ready'});edit(add(5));
 assert.equal(requests.length,2);assert.equal(requests[1].data.event.value,1);
 await reply({ante:1,trips:0});assert.equal(requests[2].data.event.value,5);
 await reply({ante:6,trips:0});assert.equal(requests[3].data.event.type,'ready');
 await reply({ante:0},{phase:'dealing',roundNo:1,readyAt:11400},300);
 assert.equal(t.editing(),null);assert.equal(requests.length,4);
 assert.equal(new Set(requests.slice(1).map(q=>q.data.requestId)).size,3);
 assert.equal(t.nextPoll(),1295);
});
test('failed action cancels queued Ready and restores actual wager',async()=>{
 const {requests,app,t,reply,edit}=fixture();await settle();await reply({ante:5,trips:0});
 edit(add(5));edit({type:'ready'});requests.at(-1).reject({code:'functions/unavailable'});await settle();
 assert.equal(requests.length,2);assert.equal(t.editing(),null);
 assert.match(app.innerHTML,/Opening wager[^<]*<\/span><strong>10/);
});
test('room updates ahead of a queued chip or unexpected draft never start a hand',async()=>{
 for(const stale of [true,false]){
  const {requests,t,reply,edit}=fixture();await settle();await reply({ante:0});
  if(stale)t.transact({type:'tick'},true);
  edit(add(10));edit({type:'ready'});await reply({ante:15});
  assert.equal(t.editing(),null);assert.equal(requests.length,2);
  assert(!requests.some(r=>r.data.event?.type==='ready'))
 }
});
test('Baccarat limit, Novo ordered bonus normalization, clear, no wagering from a different club',async()=>{
 const a=fixture('baccarat');await settle();await a.reply({bankerBet:25});a.edit(add(1,'tieBet'));
 assert.equal(a.requests.length,1);
 const b=fixture('novo');await settle();await b.reply({ante:5,express:5,dealerBonus:0});b.edit(add(5));
 assert.equal(b.t.editing().preview.express,10);
 b.edit({type:'clear'});b.edit(add(1));b.edit({type:'ready'});
 await b.reply({ante:10,express:10});assert.equal(b.requests.at(-1).data.event.type,'clear');
 await b.reply({ante:0,express:0});assert.equal(b.requests.at(-1).data.event.value,1);
 await b.reply({ante:1});assert.equal(b.requests.at(-1).data.event.type,'ready');
 await b.reply({ante:1},{phase:'dealing'});assert(b.requests.every(q=>q.data.clubId==='x'));
});
test('direct navigation lacking acceptance returns to lobby without ever submitting consent',async()=>{
 const {requests,redirects}=fixture();await settle();requests[0].reject({code:'functions/failed-precondition'});await settle();
 assert.equal(requests[1].data.op,'status');requests[1].resolve({accepted:false});await settle();
 assert.deepEqual(redirects,['index.html?club=x']);assert.equal(requests.length,2)
});
