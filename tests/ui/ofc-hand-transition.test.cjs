'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const {newTable, publish, personal} = require('../../functions/cardGamesCore');
const w = new JSDOM('<div id="root"></div>', {url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}).window;
global.window=w;
global.document=w.document;
Object.defineProperty(global,'navigator',{value:w.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'), ReactDOM={...require('react-dom'),...require('react-dom/client')};
Object.assign(w,{React,ReactDOM,PokerRuntime:require('../../assets/js/poker-runtime'),PokerTournament:require('../../assets/js/poker-tournament')});
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
const cached=new Set();
const docs=new Map(), listeners=new Map(), commands=[];
const snapshot=path=>({id:path.split('/').at(-1),metadata:{fromCache:cached.has(path)},exists:()=>docs.has(path),data:()=>docs.get(path)});
w.fb={
 db:{},auth:{currentUser:{uid:'viewer'}},doc:(_, ...parts)=>parts.join('/'),
 onSnapshot(path,options,listener){
   const cb=typeof options==='function'?options:listener;
   if(!path.includes('/priv/'))assert.equal(options.includeMetadataChanges,true);
   listeners.set(path,cb);
   queueMicrotask(()=>{if(listeners.get(path)===cb)cb(snapshot(path));});
   return ()=>listeners.delete(path);
 },
 fx:async(name,args)=>{commands.push([name,args]);return{};}
};
require('../god-session-fixture.cjs').mockComponentGrant(w.fb);
const html=fs.readFileSync(require.resolve('../../index.html'),'utf8');
const script=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(match=>match[1].includes('function OFCTable('))[1];
w.eval(script.replace(/const root = ReactDOM.createRoot[\s\S]*$/,'window.TestOFCTable=OFCTable;'));
const root=ReactDOM.createRoot(w.document.getElementById('root'));
const nodes=selector=>[...w.document.querySelectorAll(selector)];
const button=text=>nodes('button').find(b=>b.textContent.trim()===text);
const card=(v,suit)=>({id:v+suit,v,suit});
const dealt=[card(10,'♥'),card(2,'♣'),card(3,'♦'),card(4,'♠'),card(0,'★')];
const completed=Array.from({length:13},(_,index)=>card(index+2,'♦'));
function model(status,handN,{finished=Date.now(),oneSeat=false}={}){
 const t=newTable('ofc',{buyIn:100,stake:5,maxPlayers:2,rakePercent:0},'owner','main',1);
 Object.assign(t,{status,handN,seq:handN*10,turnUid:status==='playing'?'owner':null,turnStartedAt:Date.now()});
 for(const [index,uid] of (oneSeat?['owner']:['owner','guest']).entries()){
   t.players[uid]={uid,name:uid,seatIndex:index,stack:100,left:false,inHand:true,flC:0,
     top:[],mid:[],bot:[],pending:[],disc:[]};
 }
 if(status==='playing')t.players.owner.pending=dealt;
 if(status==='showdown'){
   const p=t.players.owner;
   Object.assign(p,{top:completed.slice(0,3),mid:completed.slice(3,8),bot:completed.slice(8)});
   t.showdownAt=finished;
   t.lastResults={endedAt:finished,rows:[{uid:'owner',name:'owner',pts:3,money:1.5,stack:100}]};
 }
 return t;
}
function seed(id,t){
 docs.set('tables/'+id,publish(t));
 for(const uid of Object.keys(t.players))docs.set('tables/'+id+'/priv/'+uid,personal(t,uid));
}
async function open(id,uid){
 w.fb.auth.currentUser.uid=uid;
 await React.act(async()=>root.render(React.createElement(w.TestOFCTable,{
   tableDocId:id,user:{uid,username:uid,role:'player',status:'approved'},onLeave(){},showToast(){}
 })));
}
async function update(id,t,publicOnly=false){
 seed(id,t);
 await React.act(async()=>{
   for(const [path,cb] of listeners){
     if(path==='tables/'+id||!publicOnly&&path.startsWith('tables/'+id+'/priv/'))cb(snapshot(path));
   }
 });
}
const click=node=>React.act(async()=>node.click());
function cleanWaiting(){
 assert.equal(nodes('.ofc-waiting-felt').length,1);
 assert.equal(nodes('.ofc-card,.ofc-opponent,.ofc-hero-board,.ofc-hand-status').length,0);
 assert.equal(nodes('[aria-label="Hand results"]').length,0);
}
async function run(){
 const oldLive=model('playing',2);oldLive.players.owner.top=completed.slice(0,3);
 seed('cached',oldLive);cached.add('tables/cached');await open('cached','viewer');
 assert.equal(nodes('.ofc-card').length,0,'Old cached live boards never appear before the first current server read');
 cached.delete('tables/cached');await update('cached',model('setup',4,{oneSeat:true}));cleanWaiting();

 const old=model('showdown',8,{finished:Date.now()-60000,oneSeat:true});
 seed('idle',old);
 await open('idle','viewer');
 cleanWaiting();
 assert.match(w.document.body.textContent,/Waiting for a second player/);
 await click(button('Last hand result'));
 assert.equal(nodes('[aria-label="Hand results"]').length,1);
 assert.equal(nodes('.ofc-card').length,0,'Opening history never puts old cards on the felt');
 await click(button('Keep watching'));
 cleanWaiting();

 // A fresh arrival before the review deadline did not watch this hand either.
 const recent=model('showdown',8,{oneSeat:true});
 seed('recent',recent);
 await open('recent','owner');
 cleanWaiting();
 await update('recent',model('playing',9));
 const face=nodes('button[aria-label^="Select "]')[0];
 assert.ok(face);
 const privatePath='tables/recent/priv/owner';
 const latePrivate=listeners.get(privatePath), previous=docs.get(privatePath);
 await click(face);
 await click(nodes('[data-ofc-row="top"]')[0]);
 assert.ok(button('Confirm move (1/5)'));
 await click(nodes('button').find(el=>el.textContent.includes('Cards seen')));
 assert.match(w.document.body.textContent,/Jokers:/);

 // The next hand has the same actor and street and repeats card IDs. Its public
 // snapshot arrives before the private snapshot, as Firestore can deliver them.
 const next=model('playing',10);
 await update('recent',next,true);
 assert.equal(nodes('button[aria-label^="Select "]').length,0);
 assert.equal(nodes('[data-ofc-row] .ofc-card').length,0);
 assert.doesNotMatch(w.document.body.textContent,/Jokers:/);
 assert.ok(button('Confirm move (0/5)'));
 await React.act(async()=>latePrivate({exists:()=>true,data:()=>previous}));
 assert.equal(nodes('button[aria-label^="Select "]').length,0,'Late private snapshot from preceding hand is ignored');
 await update('recent',next);
 assert.equal(nodes('button[aria-label^="Select "]').length,5);
 assert.equal(nodes('button[aria-pressed="true"]').length,0);

 // Deliver a live ending with just part of the review window left. Expiry
 // must repaint even if the between-hand document never changes again.
 await update('recent',model('showdown',10,{finished:Date.now()-4500,oneSeat:true}));
 assert.ok(nodes('.ofc-card').length>=13);
 assert.equal(nodes('[aria-label="Hand results"]').length,1);
 await React.act(async()=>new Promise(resolve=>setTimeout(resolve,650)));
 cleanWaiting();
 assert.ok(button('Last hand result'));

 const other=model('playing',10);
 seed('other',other);
 await open('other','viewer');
 assert.equal(nodes('button[aria-label^="Select "]').length,0);
 await React.act(async()=>latePrivate({exists:()=>true,data:()=>previous}));
 assert.equal(nodes('button[aria-label^="Select "]').length,0);
 await open('recent','viewer');
 cleanWaiting();
 const normalized=model('setup',10,{oneSeat:true});
 normalized.lastResults=old.lastResults;
 await update('recent',normalized);
 cleanWaiting();
 await click(button('Last hand result'));
 assert.equal(nodes('[aria-label="Hand results"]').length,1,'A saved idle summary is available on request');
 assert.equal(nodes('.ofc-card').length,0);
 await update('recent',model('playing',11));
 assert.equal(nodes('[aria-label="Hand results"]').length,0);
 assert.equal(button('Last hand result'),undefined);
 assert.equal(commands.some(([name,{op}])=>name==='pkCardGame'&&['join','start','leave','confirm','topup'].includes(op)),false);
}
run().then(()=>console.log('OFC idle board, explicit history, review expiry, hand and table transitions passed.'))
.catch(error=>{console.error(error);process.exitCode=1;})
.finally(async()=>{await React.act(async()=>root.unmount());w.close();});
