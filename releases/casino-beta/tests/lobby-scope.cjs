'use strict';
const {readFileSync}=require('node:fs');
const vm=require('node:vm'), assert=require('node:assert/strict');
const page=readFileSync(process.argv[2],'utf8');
const start=page.indexOf('function ReferenceLobbyHeader('), end=page.indexOf('function CardTableSetup(',start);
assert(start>=0&&end>start);
const target='demo_1690428';
const count=()=>calls.length;
let slots=[],index=0,queue=[],calls=[],navigations=[],showConfirm=false,tree,user='a',club='other',prompts=[];
function useState(init){
 const i=index++,state=slots[i]??={value:init};return [state.value,x=>{state.value=x}];
}
const React={useState,useRef(init){const i=index++;return slots[i]??={current:init}},useEffect(fn,deps){
 const i=index++,old=slots[i];
 if(!old||deps.some((d,n)=>old.deps[n]!==d))queue.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()}})
},createElement:(type,props,...kids)=>({type,props:props||{},kids})};
const window={fb:{fx:(fn,data)=>new Promise((resolve,reject)=>calls.push({fn,data,resolve,reject}))},PokerUnions:{useCards:()=>({})},PokerAuthUI:{},alert:msg=>prompts.push(msg),confirm:msg=>{prompts.push(msg);return showConfirm},location:{assign:u=>navigations.push(u)}};
const ctx={window,React,useState,clubCode:id=>id===target?'952226':'123456',pokerCommand:null,canOpenBackoffice:()=>false,avatarUrl:()=>'',AppReleaseControls:'release'};
const header=vm.runInNewContext(page.slice(start,end)+'\nReferenceLobbyHeader;',ctx);
function render(){
 index=0;tree=header({club:{id:club,name:'Test club'},user:{uid:user},onCashier:()=>{}});
 queue.splice(0).forEach(f=>f());
}
const buttons=t=>t&&t.kids?[...(t.type==='button'?[t]:[]),...t.kids.flatMap(buttons)]:[];
const entry=()=>buttons(tree).find(b=>b.props.className==='pt-casino-open');
const menu=()=>buttons(tree).find(b=>b.props['aria-label']==='CASINO');
const settle=async()=>{await new Promise(r=>setImmediate(r));render()};
const response={enabled:true,clubId:target,balanceMode:'isolated',version:1};
(async()=>{
 render();assert(!entry());assert.equal(count(),0);
 club=target;render();assert.equal(count(),1);assert(!entry());assert.equal(calls[0].fn,'pkCasinoBetaGate');
 user='b';render();assert.equal(count(),2);calls[0].resolve(response);await settle();assert(!entry());
 calls[1].reject(Error('denied'));await settle();assert(!entry());assert(!menu());
 user='c';render();calls[2].resolve({...response,clubId:'other'});await settle();assert(!entry());
 user='d';render();calls[3].resolve(response);await settle();assert(menu());assert(entry());
 for(let i=0;i<30;i++)render();assert.equal(count(),4);
 await entry().props.onClick();assert.equal(navigations[0],'/casino/?club='+target);
 const stale=entry().props.onClick;club='other';render();assert(!entry());assert(!menu());await stale();assert.equal(navigations.length,1);
 club=target;user='owner';render();calls[4].resolve({...response,enabled:false,canEnable:true});await settle();
 assert(entry().kids.includes('Enable Casino'));await entry().props.onClick();assert.equal(count(),5);assert.equal(navigations.length,1);
 showConfirm=true;const activation=entry().props.onClick();assert.equal(calls[5].fn,'pkCasinoBetaConfigure');
 assert.equal(calls[5].data.firstActivation,true);assert.equal(calls[5].data.virtualSeats,1);
 calls[5].resolve({ok:true});await activation;assert.equal(navigations.length,2);
 console.log('PASS: profile and club switch, denied membership, one status call, separate button and menu, owner confirmation, activation.');
})().catch(e=>{console.error(e);process.exitCode=1});
