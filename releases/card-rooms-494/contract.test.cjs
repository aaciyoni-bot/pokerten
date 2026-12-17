const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let delays=[];let state=[],cursor=0,effects=[],timers=[],calls=[];
const React={
 useMemo(fn){return fn()},
 createElement(type,props,...children){return {type,props:props||{},children:children.flat(Infinity).filter(x=>x!=null&&x!==false)}},
 useState(value){const pos=cursor++;if(!(pos in state))state[pos]=value;return [state[pos],v=>state[pos]=typeof v==='function'?v(state[pos]):v]},
 useRef(value){const pos=cursor++;return state[pos]||(state[pos]={current:value})},
 useEffect(fn,deps){const pos=cursor++;const old=state[pos];if(old&&deps.every((x,i)=>Object.is(x,old.deps[i])))return;effects.push(()=>{old?.cleanup?.();state[pos]={deps,cleanup:fn()}})}
};
const context=vm.createContext({React,document:{hidden:false},setTimeout:(fn,ms)=>(delays.push(ms),timers.push(fn),timers.length),clearTimeout(){},crypto:{randomUUID:()=> 'uuid'},PCard:()=>null,WBrand:()=>null,avatarUrl:()=>'',console});
vm.runInContext(fs.readFileSync(__dirname+'/cards.js','utf8'),context);
const card=(id,v=6,suit='♠')=>({id,v,suit,val:String(v)});
const p={id:'me',me:true,stack:100,ready:false,top:[],mid:[],bot:[]};
let t={players:[p],phase:'idle',version:'one',game:'DURAK',ready:true,stock:30,deckSize:36};
const render=()=>{cursor=0;const node=context.WorldCardRoom491({t,send:(op,args)=>calls.push({op,args}),seatId:'seat',now:0,busy:false,notice:''});while(effects.length)effects.shift()();while(timers.length)timers.shift()();return node};
const all=(n,pred)=>typeof n==='object'&&n?[...(pred(n)?[n]:[]),...n.children.flatMap(v=>all(v,pred))]:[];
render();render();assert.equal(calls.length,1);assert.equal(calls[0].args.action,'ready');assert.equal(calls[0].args.version,'one');
t={...t,version:'two',phase:'card',turn:true,turnId:'me',defenderId:'other',deadline:30000,cards:[card('c1')],pairs:[]};let r=render();
all(r,n=>n.props['aria-label']==='6 ♠').at(-1).props.onClick();r=render();
all(r,n=>n.type==='button'&&n.children.includes('PLAY'))[0].props.onClick();assert.equal(calls.at(-1).args.cardId,'c1');
state=[];t={...t,game:'OFC',pending:[card('c1'),card('c2',8,'♥')],need:2,players:[p,{id:'other',name:'Alex',ready:true,stack:120,top:[],mid:[],bot:[]}]};
r=render();all(r,n=>n.props['aria-label']==='6 ♠').at(-1).props.onClick();r=render();
all(r,n=>n.props['aria-label']==='Place in top'&&!n.props.disabled)[0].props.onClick();r=render();
all(r,n=>n.props['aria-label']==='8 ♥').at(-1).props.onClick();r=render();
all(r,n=>n.props['aria-label']==='Place in bottom'&&!n.props.disabled)[0].props.onClick();r=render();
let confirm=all(r,n=>n.type==='button'&&n.children.includes('CONFIRM 2/2'))[0];assert.equal(confirm.props.disabled,false);confirm.props.onClick();
assert.equal(calls.at(-1).args.placements.c1,'top');assert.equal(calls.at(-1).args.placements.c2,'bot');
console.log('Ready idempotency, Durak play, OFC placement/confirm passed');
// A staged click must never be shown as a completed discard. Only a private
// response can fill this panel, and it has no action or focusable element.
let dropped=[card('x',2,'♦'),card('y',8,'♥'),card('z',10,'♣'),card('j',0,'🃏')];
t={...t,myDiscards:dropped};r=render();
const panel=all(r,n=>n.type===context.PrivateDiscards495);
assert.equal(panel.length,1);
let box=context.PrivateDiscards495(panel[0].props);
assert.equal(all(box,n=>n.type==='b').length,4);
assert.equal(all(box,n=>n.props.onClick||n.type==='button').length,0);
assert.equal(all(context.PrivateDiscards495({cards:[]}),n=>n.type==='b').length,0);
assert.equal(context.PrivateDiscards495({cards:undefined}),null);
for(const [ranks,yes] of [[[12,12,4],true],[[13,13,3],true],[[14,14,10],true],[[2,2,2],true],[[11,11,9],false],[[12,13,14],false]]){
 const top=ranks.map((v,i)=>card(i,v));
 assert.equal(context.qualifies495({foul:false},{top}),yes);
 assert.equal(context.qualifies495({foul:true},{top}),false);
}
assert.equal(context.qualifies495({foul:false,resolved:{x:{v:12}}},{top:[card('x',0),card('y',12),card('z',5)]}),true);
console.log('Persistent owner-only discard panel and showdown-only TOP eligibility passed');
// The legacy view uses UUID versions. A version change alone is not a receipt.
const pile=context.confirmedPile497;
const legacy={game:'OFC',street:1,phase:'card',turn:true,version:'v1',need:2,pending:dropped.slice(0,3)};
const oldBoard={...p,bot:Array.from({length:5},(_,i)=>card('b'+i))};
const newBoard={...oldBoard,mid:[dropped[0],dropped[2]]};
const draw1=pile(null,legacy,oldBoard,'a','seat');
const ack={...legacy,version:'v2',turn:false,need:0,pending:[]};
const check=(prev,tab,me=newBoard,uid='a',seat='seat')=>pile(prev,tab,me,uid,seat)?.pile.map(c=>c.id).join();
assert.equal(check(draw1,legacy),'');
assert.equal(check(draw1,ack,oldBoard),'');
assert.equal(check(draw1,ack,{...oldBoard,mid:[dropped[0],card('foreign')]}),'');
assert.equal(check(draw1,ack),'y');
const received=pile(draw1,ack,newBoard,'a','seat');
assert.equal(check(received,ack),'y');
assert.equal(check(received,{...ack,myDiscards:[]}), '');
assert.equal(check(received,ack,newBoard,'b'),'');
assert.equal(check(received,ack,newBoard,'a','next'),'');
assert.equal(check(received,{...ack,handId:'next'}),'');
assert.equal(check(received,{...ack,street:0},p),'');
assert.equal(check(received,ack,{...newBoard,waiting:true}),undefined);
const show={...ack,phase:'idle',results:{rows:[{id:'me'}]}};
assert.equal(check(received,show),'y');
assert.equal(check(pile(received,show,newBoard,'a','seat'),legacy),'');
const fantasy=Array.from({length:16},(_,i)=>card('f'+i));
const first=pile(null,{...legacy,street:0,need:13,pending:fantasy},p,'a','seat');
assert.equal(check(first,show,{...p,top:fantasy.slice(0,3),mid:fantasy.slice(3,8),bot:fantasy.slice(8,13)}),'f13,f14,f15');
console.log('Private legacy discards require the confirmed board and reset at hand and identity boundaries');
for(const game of ['DURAK','OFC']){
 state=[];delays=[];calls=[];
 t={game,phase:'idle',version:'finish',players:[p],ready:true,turn:false,
    results:game==='OFC'?{rows:[{id:'me',foul:false,pts:5}]}:{winners:['Sam']}};
 render();render();
 assert.deepEqual(delays,[5200]);assert.equal(calls.length,1);
 assert.equal(calls[0].args.action,'ready');assert.equal(calls[0].args.version,'finish');
 t={...t,version:'ack',players:[{...p,ready:true}]};render();assert.equal(calls.length,1);
 t={...t,version:'broke',ready:false,players:[p]};render();assert.equal(calls.length,1);
 t={...t,version:'supported',ready:true,handId:'auto'};render();assert.equal(calls.length,1);
}
console.log('Legacy next-hand readiness after review is once-only, funded and versioned');
