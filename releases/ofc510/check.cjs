'use strict';
// Standalone tests for shipped client code, using invented boards and in-memory session state.
const fs=require('node:fs'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
const block=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
const code=block('const OFC_ALL52 =','const ofcHandName =')+'\n'+block('function ofcScore510(','const ofcSeatKey510=');
const calc=Function(code+'\nreturn ofcScore510')();
const cards=v=>v.split(' ').map(x=>({id:x,v:+x.slice(0,-1),suit:x.slice(-1)}));
const p=[
 {id:'a',top:cards('12♣ 12♦ 4♥'),mid:cards('8♦ 8♣ 8♥ 5♥ 10♣'),bot:cards('7♠ 14♠ 12♠ 6♠ 11♠')},
 {id:'b',top:cards('10♥ 13♦ 14♥'),mid:cards('9♠ 7♣ 2♥ 2♦ 2♠'),bot:cards('3♠ 13♠ 8♠ 4♠ 5♠')}];
const r=[{id:'a',foul:false,pts:13,stack:113},{id:'b',foul:false,pts:-13,stack:87}];
let result=calc(r,p,1);
assert.deepEqual(result.a,{top:8,mid:1,bot:1,scoop:3,adjust:0,total:13,raw:13,details:true});
for(const k of ['top','mid','bot','scoop','total'])assert.equal(result.b[k],-result.a[k]);
const short=calc([{...r[0],stack:104},{...r[1],stack:0}],p,1,{a:100,b:4});
assert.equal(short.a.total,4);assert.equal(short.a.adjust,-9);
const club=calc(r.map(({id,...x},i)=>({uid:id,...x,money:i?-3.25:3.05})),p.map(({id,...x})=>({uid:id,...x})),.25);
assert.equal(club.a.total,3.05);assert.equal(club.a.adjust,-.2);assert.equal(club.b.top,-2);
assert.equal(calc(r,[],1).a.details,false);
const ref={current:null},React={useRef:()=>ref,useLayoutEffect:f=>f()};
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
const methods=Function('React','localStorage',block('const ofcSeatKey510=','const ptChipFmt510=')+
 '\nreturn [rememberOfcJoin510,useOfcStacks510,forgetOfcSeat510]')(React,storage);
methods[0]('self','a',80);
const input={scope:'world',uid:'self',tableId:'a',players:[{id:'a',stack:70},{id:'b',stack:20,sessionStart:100}],handId:'hand',active:true};
assert.deepEqual(methods[1](input).start,{a:80,b:100});
methods[2]('self','a');assert.equal(mem.size,0);
assert(!JSON.stringify(ref).includes('top'));
for(const m of ['WorldOfcLeave510','OfcHere510','OfcReview510','WorldBotTables510','This table and other live tables','scope:\'world\',action:\'warm\'','fo-exhibition510','Hand · Chips','Leave after this hand?','Leave & foul'])assert(s.includes(m),m);
console.log('Web client checks passed for row scores, limits, club rake, session stacks and table controls.');

