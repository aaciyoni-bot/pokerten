const assert=require('node:assert/strict'),fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8'),start=html.indexOf('function FavoriteSeat522('),end=html.indexOf('\nfunction BotBuyInDialog(',start);
let saved=false,refuse=false,stars=0,reads=0,phase,hook=0,refs=[],effect,active=true,scope='authorized';
const props={user:{uid:'owner'},clubId:'club',game:'NLH',tableId:'table',seat:{isBot:true,uid:'bot',name:'Nes Cafe',fundingUid:'owner',seatIndex:2}};
const React={createElement:(type,props,...children)=>({type,props,children}),useState:initial=>[phase??(phase=initial),v=>phase=v],useRef:v=>refs[hook++]??(refs[hook-1]={current:v}),useEffect:fn=>effect=fn};
const f=new Function('React','isGodUser','canManageGame','CLUB_ID','ptL518','characterScope522','pokerCommand',html.slice(start,end)+'\nreturn FavoriteSeat522;')(React,()=>active,()=>active,'club',{current:()=> 'en'},()=>scope,async(_,d)=>{
 if(d.action==='read'){reads++;return {ok:true,version:1,game:'NLH',revision:saved?1:0,favorites:saved?[{name:'Nes Cafe'}]:[]}}
 if(d.action==='star'){stars++;if(!refuse)saved=true;return {ok:true,version:1,starred:true,name:'Nes Cafe'}}
 throw Error('unexpected action')
});
const flush=()=>new Promise(r=>setImmediate(r)),render=()=>{hook=0;return f(props)},mount=async()=>{phase=undefined;refs=[];render();const cleanup=effect();await flush();return cleanup};
const btn=()=>render()?.children[0];
(async()=>{let cleanup=await mount();assert.equal(btn().props['aria-label'],'Save to favorites');refuse=true;await btn().props.onClick();assert.equal(btn().props['aria-label'],'Retry');refuse=false;await btn().props.onClick();assert.equal(btn().props['aria-label'],'Saved to favorites');assert.equal(stars,2);cleanup();cleanup=await mount();assert.equal(btn().props['aria-label'],'Saved to favorites');assert.equal(stars,2);assert(reads>=4);active=false;assert.equal(render(),null);cleanup();console.log('Verified persisted star, failed readback, reopening and permission loss in exact player-card function')})().catch(e=>{console.error(e);process.exit(1)})
