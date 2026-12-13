import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../client/'+file,import.meta.url),'utf8');
const src=read('ui-values.js').replaceAll('export const ','const ')+'\n'+read('lobby.js').replace(/^import .*;$/gm,'')+'\n({playersMarkup,reportMarkup})';
const stat={accepted:true,enabled:true,balanceMode:'isolated',canReport:true,clubCode:'123456',shared:true,clubId:'source'};
const totals=(hands,stakeCents,payoutCents)=>({hands,stakeCents,payoutCents,netCents:payoutCents-stakeCents,houseCents:stakeCents-payoutCents});
const report={clubId:'source',...totals(7,5000,3025)};
const player={name:'Alice <img src=x>',uid:'never-in-markup',...totals(7,5000,3025),
 games:[{game:'novo',...totals(5,3000,3025)},{game:'blackjack',...totals(2,2000,0)}]};
const result={clubId:'source',players:[player],nextCursor:'opaque-token'};
const settle=()=>new Promise(r=>setImmediate(r));
class Element {
 constructor(){this.listeners={};this.isConnected=true;this.hidden=false;this.innerHTML=''}
 set textContent(text){this.innerHTML=text}
 addEventListener(k,fn){this.listeners[k]=fn}
 emit(k,page){return this.listeners[k]({target:{closest:()=>page?{dataset:{page}}:null}})}
 setAttribute(k,v){this[k]=v}
 showModal(){this.show=true}
 close(){this.show=false}
 getBoundingClientRect(){return {top:0}}
 scrollIntoView(){}
}
async function boot(status){
 const n={},calls=[],waiting=[];
 for(const id of ['casino-lobby','casino-consent','casino-agree','consent-status','club-report-toggle','club-report','casino-players-toggle','casino-players'])n['#'+id]=new Element();
 n['#club-report'].hidden=n['#casino-players'].hidden=true;
 const window=new Element();
 const ctx={window,document:{querySelector:q=>n[q]},clubId:'source',currentUser:async()=>true,call:(fn,data)=>{
  assert.equal(fn,'pkCasinoBetaGate');assert.equal(data.clubId,'source');calls.push({...data});
  return ['summary','players'].includes(data.op)?new Promise((resolve,reject)=>waiting.push({resolve,reject})):Promise.resolve(data.op==='status'?status:stat);
 }};
 const helpers=vm.runInNewContext(src,ctx);await settle();
 return {n,calls,waiting,window,...helpers,lobby:n['#casino-lobby'],box:n['#casino-agree'],open:()=>n['#club-report-toggle'].emit('click'),
  expand:()=>n['#casino-players-toggle'].emit('click'),panel:n['#club-report'],rows:n['#casino-players']};
}
test('owner access and acknowledgement precede summary; players fetched only on demand',async()=>{
 const user=await boot({...stat,canReport:false,shared:false});
 assert.match(user.lobby.innerHTML,/Club 123456/);assert.match(user.lobby.innerHTML,/Club tables/);assert.doesNotMatch(user.lobby.innerHTML,/Club report/);
 assert.match(user.lobby.innerHTML,/club=source&game=ultimate/);assert.deepEqual(user.calls.map(c=>c.op),['status']);
 const t=await boot({...stat,accepted:false});
 assert.equal(t.lobby.innerHTML,'');assert(t.n['#casino-consent'].show);
 t.box.checked=true;await t.box.emit('change');assert(!t.n['#casino-consent'].show);
 assert.match(t.lobby.innerHTML,/Club report/);assert.match(t.lobby.innerHTML,/Shared tables/);
 assert.deepEqual(t.calls.map(c=>c.op),['status','accept']);
 const opening=t.open();t.open();t.open();assert.deepEqual(t.calls.map(c=>c.op),['status','accept','summary']);
 t.waiting.shift().resolve(report);await opening;assert.match(t.panel.innerHTML,/-19.75/);assert.match(t.panel.innerHTML,/\+19.75/);
 assert.match(t.panel.innerHTML,/Player results/);assert.equal(t.calls.length,3);
 t.expand();t.expand();t.expand();assert.equal(t.calls.length,4);assert.deepEqual(t.calls.at(-1),{op:'players',clubId:'source',limit:10});
 t.waiting.shift().resolve(result);await settle();
 assert.match(t.rows.innerHTML,/>Casino</);assert.match(t.rows.innerHTML,/Alice &lt;img/);assert.doesNotMatch(t.rows.innerHTML,/<img|never-in-markup|opaque-token/);
 assert.match(t.rows.innerHTML,/Novo Poker/);assert.match(t.rows.innerHTML,/Blackjack/);assert.match(t.rows.innerHTML,/\+0.25/);
 assert.match(t.rows.innerHTML,/-19.75/);assert.match(t.rows.innerHTML,/Page 1/);
 t.rows.emit('click');assert.equal(t.calls.length,4);
 t.rows.emit('click','next');t.rows.emit('click','next');assert.equal(t.calls.length,5);assert.equal(t.calls.at(-1).cursor,result.nextCursor);
 t.waiting.shift().resolve({...result,nextCursor:null});await settle();
 assert.match(t.rows.innerHTML,/Page 2/);t.rows.emit('click','next');assert.equal(t.calls.length,5);
 t.rows.emit('click','previous');assert.equal(t.calls.at(-1).cursor,undefined);
 t.expand();t.waiting.shift().resolve(result);await settle();assert(t.rows.hidden);assert.equal(t.rows.innerHTML,'');
 await t.open();assert(t.panel.hidden);assert.equal(t.panel.innerHTML,'');
 t.window.emit('pagehide');assert.equal(t.lobby.innerHTML,'');
});
test('rejects other clubs, invalid arithmetic, unrecognized games and mismatched breakdowns',async()=>{
 const t=await boot(stat);
 for(const r of [{...report,clubId:'other'},{...report,houseCents:42}])assert.throws(()=>t.reportMarkup(r));
 for(const r of [{...result,clubId:'other'},{...result,players:[{...player,hands:1}]},{...result,players:[{...player,games:[{game:'unexpected',...totals(7,5000,3025)}]}]}])assert.throws(()=>t.playersMarkup(r,0));
 const open=t.open();t.waiting.shift().resolve(report);await open;t.expand();
 t.waiting.shift().resolve({...result,clubId:'other'});await settle();assert.match(t.rows.innerHTML,/unavailable/);assert.doesNotMatch(t.rows.innerHTML,/Alice/);
 assert.match(t.playersMarkup({...result,players:[],nextCursor:null},0),/No player results/);
});
