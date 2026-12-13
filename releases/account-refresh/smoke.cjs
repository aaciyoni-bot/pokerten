'use strict';
// Offline component smoke test. Uses the patched page's actual components, hook
// bodies and request de-duplicator, with a tiny hook host and synthetic backend.
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(process.argv[2], 'utf8');
const vm = require('node:vm');
function section(start,end,offset=0){
  const a=html.indexOf(start,offset),b=html.indexOf(end,a+start.length);
  assert(a>=0&&b>a,'Missing source anchor: '+start);
  return html.slice(a,b);
}
const calls=[],document=new EventTarget(),window=new EventTarget();
window.fb={auth:{currentUser:{uid:'test'}},fx(name,args){
  assert.equal(name,'pkClubDirectory');assert.equal(args.accountingOnly,true);
  return new Promise((resolve,reject)=>calls.push({args,resolve,reject}));
}};
window.PokerAuthUI={withTimeout:p=>p};
let slots=[],cursor=0,run=[],tree,component,props,dirty=false;
function useState(initial){
  const i=cursor++;
  const slot=slots[i]??={value:initial};
  return [slot.value,value=>{
    assert.equal(slots[i],slot,'Late response wrote after unmount');
    const next=typeof value==='function'?value(slot.value):value;
    if(!Object.is(next,slot.value)){slot.value=next;dirty=true;}
  }];
}
function useEffect(fn,deps){
  const i=cursor++,prev=slots[i];
  if(!prev||deps.some((v,j)=>!Object.is(v,prev.deps[j]))){
    run.push(()=>{prev?.cleanup?.();slots[i]={deps,cleanup:fn()};});
  }
}
const React={Fragment:'fragment',createElement(type,attrs,...children){
  return typeof type==='function'? type({...attrs,children}):{type,attrs:attrs||{},children};
}};
const sandbox=vm.createContext({window,document,React,useState,useEffect,queueMicrotask,
  CLUB_ID:'demo',crypto:require('node:crypto').webcrypto,clubCode:x=>x,
  canManageClub:u=>u.role==='manager',canOpenBackoffice:u=>u.role==='manager',
  isGodUser:()=>false,formatMoney:String,Coin:({amount})=>String(amount),
  clubRequestError:(_e,s)=>s,round2:n=>Math.round(100*n)/100});
const admin=html.indexOf('function BackofficeView(');
const effect=section('  useEffect(()=>{\n    if(!directoryLoaded)return;', '  useEffect(() => {',admin);
const refresh=section("React.createElement('button',{type:'button',className:'btn-outline rounded-xl px-3 py-2 text-sm',disabled:accountingLoading,",', React.createElement("p"',admin);
const source=[
  section('const pokerCommand=','\n'),
  section('function AccountNumbers(', 'const QUICK_EMOJIS'),
  section('function PlayerWallet(', 'function ClubShellNav('),
  // Execute just the accounting effect/control of the larger Backoffice view.
  'function Totals({user}){ const directoryLoaded=true,directoryScope=user.uid+":"+CLUB_ID;',
  section('  const [accounting,setAccounting]', '  const [rakeTotals', admin),
  section('  const currentAccounting=accounting?', '  const [memFilter',admin),
  effect,
  'return React.createElement("div",null,'+refresh+',accountNumbers(currentAccounting?.club));}',
  '({OwnBalanceNumbers,PlayerWallet,Totals})'
].join('\n');
const {OwnBalanceNumbers,PlayerWallet,Totals}=vm.runInContext(source,sandbox);
function render(){
  let turns=0;
  do{
    assert(++turns<20,'render loop');dirty=false;run=[];cursor=0;
    tree=component(props);
    for(const apply of run)apply();
  }while(dirty);
}
async function settle(){
  await new Promise(resolve=>setImmediate(resolve));
  if(dirty)render();
  await new Promise(resolve=>setImmediate(resolve));
  if(dirty)render();
}
const label=n=>typeof n==='object'&&n?n.children.map(label).join(''):typeof n==='boolean'||n==null?'':String(n);
function buttons(n){return !n?.children?[]:[...(n.type==='button'?[n]:[]),...n.children.flatMap(buttons)];}
async function click(title){
  const b=buttons(tree).find(n=>label(n)===title);
  assert(b&&!b.attrs.disabled,'Missing/disabled button: '+title);b.attrs.onClick();render();await settle();
}
function release(){
  for(const slot of slots)slot?.cleanup?.();
  slots=[];dirty=false;
}
async function mount(view,compact=false,role='manager'){
  release();component=view;props={user:{uid:'test',role,status:'approved',balance:800},compact};
  render();await settle();
}
function result(balance,atTables,profit,bonus=25){
  const row={balance,onTables:atTables,chips:balance+atTables,result:profit,totalResult:profit+10};
  return {accounting:{players:{test:row},club:row},wallet:{bonus}};
}
async function answer(...values){calls.at(-1).resolve(result(...values));await settle();}
const count=n=>assert.equal(calls.length,n,'Unexpected accounting query count');
const shown=s=>assert(label(tree).includes(s),'Missing '+s+' in '+label(tree));
const change=()=>window.dispatchEvent(new Event('pk-club-changed'));
(async()=>{
  document.hidden=true;await mount(OwnBalanceNumbers,true,'player');count(0);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));await settle();count(1);
  await answer(800,200,75);shown('Current balance1000');shown('Cycle profit / loss+75');
  assert(!label(tree).includes('Lifetime'));assert.equal(buttons(tree).length,0);
  await mount(OwnBalanceNumbers);count(2);await answer(800,100,-65);
  shown('Current balance900');shown('Cycle profit / loss-65');shown('Lifetime profit / loss-55');
  await click('Refresh balance');count(3);await answer(800,150,-15);shown('Current balance950');
  change();change();await settle();count(4);
  props.user={...props.user,balance:840};render();await settle();count(5);
  await answer(840,200,115);shown('Current balance1040');
  calls[3].resolve(result(800,120,-45));await settle();shown('Current balance1040');
  await mount(PlayerWallet);count(6);assert.equal(calls[5].args.wallet,true);
  await answer(800,80,2);shown('Total chips880');shown('Wallet balance800');shown('Chips at tables80');shown('Available to withdraw775');
  await click('Refresh balance');count(7);await answer(810,0,12,0);shown('Total chips810');shown('Available to withdraw810');
  await click('Refresh balance');count(8);calls[7].reject(new Error('fixture'));await settle();
  shown('Your balance could not be refreshed');await click('Retry');count(9);await answer(840,0,42);shown('Total chips840');
  await mount(Totals);count(10);await answer(1200,100,40);shown('Current balance1300');
  await click('Refresh totals');count(11);await answer(1200,125,65);shown('Current balance1325');shown('Cycle profit / loss+65');
  document.hidden=true;change();change();await settle();count(11);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));await settle();count(12);
  release();await answer(100,30,1);change();await settle();count(12);
  console.log('PASS: lobby, profile, wallet breakdown & retry, management accounting hook & refresh, hidden tab, stale response and unmount.');
})().catch(error=>{console.error(error);process.exitCode=1;});
