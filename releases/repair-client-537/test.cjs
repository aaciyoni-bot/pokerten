const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
let state=[],cursor=0,effects=[],allow=true,active='admin',calls=[],docHidden=false;
const handlers=new Map();
let roster={ok:true,rosterVersion:1,version:'h1',pauseRevision:'p1',canSeat:true,available:[{alias:'Shahar',avatarSeed:'av3d::butterfly'},{alias:'Maya'}],seats:[{index:2,alias:'Evan',paused:false,queued:false,renameAllowed:true}]};
const React={
 createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity).filter(x=>x!=null&&x!==false)}),
 useState(initial){const n=cursor++;if(!state[n])state[n]={value:initial};return [state[n].value,v=>state[n].value=typeof v==='function'?v(state[n].value):v]},
 useReducer(fn,initial){let [v,set]=this.useState(initial);return [v,()=>set(fn(v))]},
 useRef(initial){const n=cursor++;if(!state[n])state[n]={current:initial};return state[n]},
 useEffect(fn,deps){let n=cursor++;let prev=state[n];if(!prev||!deps.every((v,i)=>Object.is(v,prev.deps[i]))){effects.push(()=>{prev?.cleanup?.();state[n]={deps,cleanup:fn()}})}}
};
const window={fb:{auth:{get currentUser(){return {uid:active}}},fx:async(name,req)=>{
 assert.equal(name,'pkWorld'); calls.push(req);
 if(req.action==='list')return structuredClone(roster);
 assert.equal(req.version,roster.version);assert.equal(req.pauseRevision,roster.pauseRevision);
 if(req.action==='seat'){assert.equal(req.name,'Shahar');roster.seats.push({index:3,alias:'Shahar',paused:false,queued:false,renameAllowed:true});roster.available=roster.available.filter(x=>x.alias!=='Shahar')}
 if(req.action==='pause'){let s=roster.seats.find(x=>x.index===req.seatIndex);s.paused=req.enabled}
 roster.pauseRevision+='x';return {ok:true};
}},addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name)};
const document={get hidden(){return docHidden},addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name)};
const context={React,window,document,isGodUser:()=>allow,isHebrew519:()=>false};
const use=vm.runInNewContext(fs.readFileSync(__dirname+'/roster.js','utf8')+'\nuseWorldRoster537',context);
const props={uid:'admin',profile:{},pool:'NLH-5',roomId:'NLH-5-1',enabled:true,busy:false};
function render(p=props){cursor=0;effects=[];const result=use(p);effects.forEach(fn=>fn());return result;}
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
function find(el,label){if(!el||typeof el!=='object')return null;if(el.type==='button'&&el.children.includes(label))return el;for(const c of el.children||[]){const match=find(c,label);if(match)return match}return null}
function type(el,kind){if(!el||typeof el!=='object')return null;if(el.type===kind)return el;for(const c of el.children||[]){const m=type(c,kind);if(m)return m}return null}
(async()=>{
 allow=false;assert.equal(render().toggle,null);await tick();assert.equal(calls.length,0);
 allow=true;render();await tick();let r=render();assert.ok(r.toggle);assert.equal(calls.length,1);
 r.toggle.props.onClick();await tick();r=render();assert.ok(r.panel);assert.ok(find(r.panel,'Sit Out'));
 type(r.panel,'select').props.onChange({target:{value:'Shahar'}});r=render();
 await find(r.panel,'Seat selected bot').props.onClick();await tick();r=render();assert.equal(roster.seats.length,2);assert.equal(calls.filter(c=>c.action==='seat').length,1);
 await find(r.panel,'Sit Out').props.onClick();await tick();r=render();assert.ok(find(r.panel,'Back In'));assert.equal(roster.seats[0].paused,true);
 await find(r.panel,'Back In').props.onClick();await tick();assert.equal(roster.seats[0].paused,false);
 r=render({...props,busy:true});assert.ok(find(r.panel,'Sit Out').props.disabled);
 active='other';assert.equal(render().toggle,null);await tick();assert.equal(render().panel,null);
 console.log('WORLD client roster: role/auth gate, select, explicit seat, sit out, back in, busy button guard, account switch passed.');
})().catch(e=>{console.error(e);process.exit(1)});
