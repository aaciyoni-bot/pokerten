const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
// Simulated renders of the actual client hook, without Firebase or writes.
function environment(){
  const storage=new Map();
  let slot=0, slots=[], effects=[], dirty=false;
  const useState=initial=>{const i=slot++;if(!(i in slots))slots[i]=initial;return [slots[i],v=>{if(slots[i]!==v){slots[i]=v;dirty=true}}]};
  const useRef=initial=>{const i=slot++;if(!(i in slots))slots[i]={current:initial};return slots[i]};
  const effect=(fn,deps)=>{const i=slot++;const old=slots[i];if(!old||deps.some((x,j)=>!Object.is(x,old.deps[j]))){old?.cleanup?.();slots[i]={deps};effects.push(()=>slots[i].cleanup=fn())}};
  const c=vm.createContext({useState,useRef,useEffect:effect,React:{useLayoutEffect:effect},isGodUser:()=>false,window:{fb:{auth:{currentUser:{emailVerified:false}}}},crypto:webcrypto,TextEncoder,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
  vm.runInContext(readFileSync(__dirname+'/chat-window.js','utf8'),c);
  const user={uid:'player'};
  const make=(seated,nums)=>({players:seated?{player:{}}:{},chat:nums.map(at=>({at}))});
  function render(table,enabled=true,tableId='table'){
    let v;
    for(let i=0;i<4;i++){
      slot=0;effects=[];dirty=false;
      v=c.useChatHistoryWindow(table,user,'poker',tableId,enabled);
      for(const f of effects)f();
      if(!dirty)break;
    }
    return Array.from(table.chat.filter(m=>m.at>v).map(m=>m.at));
  }
  return {c,render,make,user,storage,unmount:()=>{slots=[];effects=[]}};
}
test('hide preexisting chat, keep seated lobby return, reset complete departure',()=>{
  const {c,render,make,user,unmount}=environment();
  assert.deepEqual(render(make(false,[10,20])),[]);
  assert.deepEqual(render(make(true,[10,20,30])),[30]);
  unmount();
  assert.deepEqual(render(make(true,[10,20,30,40])),[30,40]);
  c.endTableChat(user,'poker','table');unmount();
  assert.deepEqual(render(make(false,[10,20,30,40,50])),[]);
  assert.deepEqual(render(make(true,[10,20,30,40,50,60])),[60]);
});
test('no data storage by headless table; independent table IDs',()=>{
  const {render,make,storage}=environment();
  assert.deepEqual(render(make(true,[10,20]),false),[]);
  assert.equal(storage.size,0);
  assert.deepEqual(render(make(true,[10,20,30])),[]);
  assert.deepEqual(render(make(true,[10,20,30,40])),[40]);
  assert.deepEqual(render(make(true,[10,20,30,40]),true,'second'),[]);
});
test('seat lost in active view hides the chat accumulated before that point',()=>{
  const {render,make}=environment();
  render(make(true,[10]));
  assert.deepEqual(render(make(true,[10,20])),[20]);
  assert.deepEqual(render(make(false,[10,20,30])),[]);
  assert.deepEqual(render(make(true,[10,20,30,40])),[40]);
});
