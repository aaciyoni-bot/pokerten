const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let state=[],cursor=0,effects=[],timers=[],calls=[];
const React={
 createElement(type,props,...children){return {type,props:props||{},children:children.flat(Infinity).filter(x=>x!=null&&x!==false)}},
 useState(value){const pos=cursor++;if(!(pos in state))state[pos]=value;return [state[pos],v=>state[pos]=typeof v==='function'?v(state[pos]):v]},
 useRef(value){const pos=cursor++;return state[pos]||(state[pos]={current:value})},
 useEffect(fn,deps){const pos=cursor++;const old=state[pos];if(old&&deps.every((x,i)=>Object.is(x,old.deps[i])))return;effects.push(()=>{old?.cleanup?.();state[pos]={deps,cleanup:fn()}})}
};
const context=vm.createContext({React,document:{hidden:false},setTimeout:fn=>(timers.push(fn),timers.length),clearTimeout(){},crypto:{randomUUID:()=> 'uuid'},PCard:()=>null,WBrand:()=>null,avatarUrl:()=>'',console});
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
