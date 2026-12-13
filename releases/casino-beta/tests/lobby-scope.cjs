'use strict';
const {readFileSync}=require('node:fs');
const vm=require('node:vm'), assert=require('node:assert/strict');
const page=readFileSync(process.argv[2],'utf8');
const start=page.indexOf('function ReferenceLobbyHeader('), end=page.indexOf('function CardTableSetup(',start);
assert(start>=0&&end>start);
const target='firstClub',other='otherClub';
const count=()=>calls.length;
let slots=[],index=0,queue=[],calls=[],navigations=[],showConfirm=false,tree,user='',club=other,prompts=[];
function useState(init){
 const i=index++,state=slots[i]??={value:init};return [state.value,x=>{state.value=x}];
}
const React={useState,useRef(init){const i=index++;return slots[i]??={current:init}},useEffect(fn,deps){
 const i=index++,old=slots[i];
 if(!old||deps.some((d,n)=>old.deps[n]!==d))queue.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()}})
},createElement:(type,props,...kids)=>({type,props:props||{},kids})};
const window={fb:{fx:(fn,data)=>new Promise((resolve,reject)=>calls.push({fn,data,resolve,reject}))},PokerUnions:{useCards:()=>({})},PokerAuthUI:{},alert:msg=>prompts.push(msg),confirm:msg=>{prompts.push(msg);return showConfirm},location:{assign:u=>navigations.push(u)}};
const ctx={window,React,useState,clubCode:id=>id===target?'123456':'654321',pokerCommand:null,canOpenBackoffice:()=>false,avatarUrl:()=>'',AppReleaseControls:'release'};
const header=vm.runInNewContext(page.slice(start,end)+'\nReferenceLobbyHeader;',ctx);
function render(){
 window.fb.auth={currentUser:{uid:user}};
 index=0;tree=header({club:{id:club,name:'Test '+club,unionId:'client-value-ignored'},user:{uid:user},onCashier:()=>{}});
 queue.splice(0).forEach(f=>f());
}
const buttons=t=>t&&t.kids?[...(t.type==='button'?[t]:[]),...t.kids.flatMap(buttons)]:[];
const entry=()=>buttons(tree).find(b=>b.props.className==='pt-casino-open');
const menu=(label='CASINO')=>buttons(tree).find(b=>b.props['aria-label']===label);
const settle=async()=>{await new Promise(r=>setImmediate(r));render()};
const response=(clubId,opts={})=>({enabled:true,clubId,balanceMode:'isolated',version:1,...opts});
function switchTo(source,uid){
 const n=count();club=source;user=uid;render();
 assert(!entry());assert(!menu());assert(!menu('Enable Casino'));
 assert.equal(count(),n+1);
 const call=calls.at(-1);
 assert.equal(call.fn,'pkCasinoBetaGate');
 assert.deepEqual({...call.data},{clubId:source,op:'status'});
 return call;
}
(async()=>{
 render();assert(!entry());assert.equal(count(),0);
 const old=switchTo(target,'a'),next=switchTo(target,'b');
 old.resolve(response(target));await settle();assert(!entry());
 next.reject(Error('denied'));await settle();assert(!entry());assert(!menu());
 switchTo(other,'b').resolve(response(target));await settle();assert(!entry());
 switchTo(other,'c').resolve(response(other,{balanceMode:'wrong'}));await settle();assert(!entry());
 switchTo(other,'d').resolve(response(other,{enabled:false}));await settle();assert(!entry());assert(!menu('Enable Casino'));

 const first=switchTo(target,'member');
 const busyCount=count();for(let i=0;i<30;i++)render();assert.equal(count(),busyCount);
 first.resolve(response(target));await settle();assert(menu());assert(entry());
 for(let i=0;i<30;i++)render();assert.equal(count(),busyCount);
 const stale=entry().props.onClick;
 await stale();assert.deepEqual(navigations,['/casino/?club='+target]);
 const second=switchTo(other,'member');
 await stale();assert.equal(navigations.length,1);
 second.resolve(response(other));await settle();assert(entry());assert(menu());
 await menu().props.onClick();assert.deepEqual(navigations,['/casino/?club='+target,'/casino/?club='+other]);

 // Only the active owner's explicit confirmation can start the selected club.
 const owner={enabled:false,canEnable:true};
 switchTo(other,'owner').resolve(response(other,owner));await settle();assert(entry().kids.includes('Enable Casino'));assert(menu('Enable Casino'));
 const before=count();await entry().props.onClick();assert.equal(count(),before);assert.equal(navigations.length,2);
 assert.match(prompts.at(-1),/654321/);
 showConfirm=true;
 const pending=entry().props.onClick();await menu('Enable Casino').props.onClick();
 assert.equal(count(),before+1);const activation=calls.at(-1);
 assert.equal(activation.fn,'pkCasinoBetaConfigure');assert.equal(activation.data.clubId,other);
 assert.equal(activation.data.firstActivation,true);assert.equal(activation.data.virtualSeats,0);
 assert(!('unionId' in activation.data));
 // An old positive reply cannot navigate after an A -> B -> A switch.
 const delayed=switchTo(target,'owner');
 const returned=switchTo(other,'owner');
 delayed.resolve(response(target));activation.resolve({ok:true});await pending;await settle();
 assert(!entry());assert.equal(navigations.length,2);
 returned.resolve(response(other,owner));await settle();
 // In supported browsers an owner can opt into one virtual seat. Merely
 // opening or dismissing the dialog must not make a request.
 function byType(t,tag){return t?.type===tag?t:t?.kids?.map(x=>byType(x,tag)).find(Boolean)}
 const modal=byType(tree,'dialog'),form=byType(modal,'form');
 assert.equal(byType(modal,'input').props.defaultChecked,false);
 modal.props.ref.current={open:false,showModal(){this.open=true},close(){this.open=false}};
 const beforeModal=count();
 window.fb.auth.currentUser.uid='different';entry().props.onClick();assert(!modal.props.ref.current.open);
 window.fb.auth.currentUser.uid=user;entry().props.onClick();assert(modal.props.ref.current.open);
 modal.props.ref.current.close();assert.equal(count(),beforeModal);
 entry().props.onClick();
 const submit=checked=>form.props.onSubmit({preventDefault(){},currentTarget:{elements:{virtualSeat:{checked}}}});
 const current=submit(true);assert.equal(count(),beforeModal+1);assert.equal(calls.at(-1).data.virtualSeats,1);
 assert(!modal.props.ref.current.open);calls.at(-1).resolve({ok:true});await current;
 assert.deepEqual(navigations,['/casino/?club='+target,'/casino/?club='+other,'/casino/?club='+other]);
 const prev=count();user='';render();assert(!entry());assert(!menu());assert.equal(count(),prev);
 console.log('PASS: multiple clubs, account isolation, no client union routing, no polling, scoped activation, late-response safety.');
})().catch(e=>{console.error(e);process.exitCode=1});
