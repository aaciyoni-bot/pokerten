'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const w=new JSDOM('<div id="root"></div>',{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}).window;
global.window=w;global.document=w.document;
Object.defineProperty(global,'navigator',{value:w.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'), ReactDOM=require('react-dom/client'), {Simulate}=require('react-dom/test-utils');
w.React=React;w.ReactDOM=ReactDOM;w.PokerRuntime=require('../../assets/js/poker-runtime');w.PokerTournament=require('../../assets/js/poker-tournament');
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
const user={uid:'owner',role:'club_owner',username:'Owner',balance:1000,status:'approved'};
const calls=[],opened=[],messages=[];
let fail=false;
w.fb={auth:{currentUser:{uid:'owner',email:'owner@example.test'}},db:{},
 fx:async(name,data)=>{
  if(name==='pkClubDirectory')return{accounting:{players:{}}};
  assert.equal(name,'pkCardTableCreate');calls.push(data);
  if(fail){fail=false;throw new Error('Connection lost');}return{tableId:'new-table',ok:true};
 },getDocs:async()=>({docs:[]}),getDoc:async()=>({exists:()=>false}),doc:(_,...p)=>p.join('/'),collection(){},query(){},where(){},
 onSnapshot:()=>()=>{}};
require('../god-session-fixture.cjs').mockComponentGrant(w.fb);
const src=fs.readFileSync(require.resolve('../../index.html'),'utf8');
const script=[...src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('function LobbyView('))[1];
w.eval(script.replace(/const root = ReactDOM.createRoot[\s\S]*$/,'window.TestLobby = LobbyView;'));
const root=ReactDOM.createRoot(w.document.getElementById('root'));
const render=(type,account=user)=>React.act(async()=>root.render(React.createElement(w.TestLobby,{
 key:type+account.uid,tab:type,user:account,tables:[],tablesLoaded:true,tournaments:[],clubSettings:{rakePct:4.5},
 setTab(){},onJoinDurak:t=>opened.push(t),onJoinOfc:t=>opened.push(t),showToast:t=>messages.push(t)
})));
const button=text=>[...w.document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
const field=text=>[...w.document.querySelectorAll('.card-setup-field')].find(l=>l.querySelector('span').textContent===text).querySelector('input,select');
const change=(label,value)=>React.act(async()=>Simulate.change(field(label),{target:{value}}));
const click=button=>React.act(async()=>button.click());
const preview=()=>w.document.querySelector('.card-setup-preview').textContent;
(async()=>{
 w.localStorage.setItem('durakTpl_main',JSON.stringify([{name:'Old transfer',opts:{deckSize:52,buyIn:250,maxPlayers:6,variant:'perevodnoy',bluff:true}}]));
 await render('durak');await click(button('New table'));
 assert.match(preview(),/Club rake4.5%/);assert.match(preview(),/500 chips per player/);await click(button('Old transfer'));
 assert.equal(field('Deck').value,'52');assert.equal(field('Seats').value,'6');assert.match(preview(),/Transfer · 52 cards · Bluff/);
 await change('Table name (optional)','  Friday  ');await change('Buy-in per game (chips)','125.50');
 await click(button('Open table'));assert.equal(calls[0].settings.tableName,'Friday');assert.equal(calls[0].settings.buyIn,125.5);
 assert.equal(calls[0].settings.maxPlayers,6);assert.equal(calls[0].settings.bluff,true);assert.equal(opened[0].type,'durak');
 await render('ofc');await click(button('New table'));assert.match(preview(),/0.5 chips/);
 await change('Table name (optional)','Late game');await change('Starting stack (chips)','100');await change('Match value (chips)','100.01');
 assert.equal(button('Open table').disabled,true);assert.match(w.document.querySelector('.card-setup-error').textContent,/up to the starting stack/);
 await change('Match value (chips)','0.25');await change('Seats','3');assert.match(preview(),/0.03 chips/);assert.match(preview(),/third/);
 await click(button('Save as template'));await change('Match value (chips)','12');await click(button('Late game'));assert.equal(field('Match value (chips)').value,'0.25');
 fail=true;await click(button('Open table'));assert.equal(messages.at(-1),'Connection lost');assert.equal(opened.length,1);
 await React.act(async()=>{button('Open table').click();button('Open table')?.click();});
 assert.equal(calls.length,3);assert.equal(calls[1].requestId,calls[2].requestId,'an uncertain retry opens just one table');
 assert.equal(calls[2].settings.stake,.25);assert.equal(calls[2].settings.maxPlayers,3);assert.equal(opened[1].type,'ofc');
 const player={...user,uid:'ordinary',role:'player'};
 for(const type of ['durak','ofc']){await render(type,player);assert.equal(button('New table'),undefined);}
 await React.act(async()=>root.unmount());w.close();console.log('PASS both card-table setup flows, saved setups, point rounding, permissions and creation retries.');
})().catch(error=>{console.error(error);process.exitCode=1;w.close();});
