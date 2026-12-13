import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
const read=path=>readFileSync(new URL('../client/'+path,import.meta.url),'utf8');
const code=read('ui-values.js').replaceAll('export const ','const ')+'\n'+read('table.js').replace(/^import .*;$/gm,'')+'\n({transact,returnToLobby,nextPoll,room:()=>room});';
test('hidden/idle pause, action queued behind poll, leave and late join',async()=>{
 const document=new EventTarget(),window=new EventTarget(),app={},toast={classList:{add(){},remove(){}}};
 document.hidden=true;
 document.querySelector=s=>s==='#shared-app'?app:s==='#shared-toast'?toast:null;
 let now=1000000,seq=0;const timers=new Map(),requests=[],navigations=[];
 const ctx={URL,document,window,localStorage:{getItem:()=> 'off'},location:{href:'https://example.test/casino/table.html?club=x',assign:p=>navigations.push(p)},Date:{now:()=>now},
 crypto:{randomUUID},setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout:id=>timers.delete(id),setInterval:()=>{},clubId:'x',currentUser:async()=>true,
 call:(name,data)=>name==='pkCasinoBetaGate'?Promise.resolve({accepted:true}):new Promise((resolve,reject)=>requests.push({data,resolve,reject}))};
 const t=vm.runInNewContext(code,ctx);
 const settle=()=>new Promise(r=>setImmediate(r));
 function visible(v){document.hidden=!v;document.dispatchEvent(new Event('visibilitychange'))}
 const respond=(phase,seat=true,hand=null)=>requests.at(-1).resolve({wallet:seat?8000:10000,ownId:seat?'x':null,room:{phase,version:requests.length,roundNo:1,serverNow:now,dealer:[],board:[],turn:null,deadline:null,players:seat?[{id:'x',name:'Guest',seat:2,stack:2000,draft:{ante:0,trips:0},hand}]:[]}});
 await settle();assert.equal(requests.length,0);visible(true);await settle();assert.equal(requests.length,1);
 respond('betting',false);await settle();assert.equal(t.nextPoll(),15000);
 now+=61000;assert.equal(t.nextPoll(),null);
 visible(false);await t.transact({type:'tick'},true);assert.equal(requests.length,1);assert.equal(timers.size,0);
 visible(true);await settle();const tick=[...timers.values()].find(x=>x.ms===0);assert.ok(tick);tick.fn();await settle();
 const join=t.transact({type:'join',seat:2});assert.equal(requests.length,2);
 respond('betting',false);await settle();assert.equal(requests[2].data.op,'join');respond('settled');assert.equal(await join,true);assert.match(app.innerHTML,/Next hand/);
 const refresh=t.transact({type:'tick'},true);respond('dealing',true,{player:[],folded:false});await refresh;
 t.room().turn='x';assert.equal(t.nextPoll(),7500);
 t.room().deadline=now+30000;assert.equal(t.nextPoll(),3500);
 t.room().deadline=null;now+=61000;assert.equal(t.nextPoll(),null);
 await t.returnToLobby();assert.equal(navigations.length,0);assert.match(toast.textContent,/Finish this hand/);
 const next=t.transact({type:'tick'},true);respond('betting');await next;
 const failed=t.returnToLobby();requests.at(-1).reject({code:'functions/unavailable'});await failed;assert.equal(navigations.length,0);
 const leave=t.returnToLobby();assert.equal(requests.at(-1).data.op,'leave');assert.equal(navigations.length,0);respond('betting',false);await leave;
 assert.deepEqual(navigations,['index.html?club=x']);
});
test('five player cards and dealer finale are revealed individually without per-card network requests',()=>{
 let now=10000;
 const ctx={URL,localStorage:{getItem:()=> 'off'},location:{href:'https://example.test/casino/table.html?club=x&game=novo'},
 document:Object.assign(new EventTarget(),{hidden:true}),window:new EventTarget(),Date:{now:()=>now},clearTimeout(){},setTimeout(){}};
 const t=vm.runInNewContext(code+`\n(()=>{view='x';room.players=[{id:'x',hand:{player:[1,2,3,4,5]}}];room.phase='dealing';room.readyAt=12850;
 return {step(){syncReveal();return [revealed,shownDealer.filter(Boolean).length].join(',')},finish(){room.phase='settled';room.dealer=[1,2,3,4,5]}}
 })()`,ctx);
 ctx.document.hidden=false;assert.equal(t.step(),'0,0');
 for(let i=1;i<=5;i++){now+=430;assert.equal(t.step(),i+',0')}
 t.finish();for(let i=1;i<=5;i++){now+=430;assert.equal(t.step(),'5,'+i);assert.equal(t.step(),'5,'+i)}
});
