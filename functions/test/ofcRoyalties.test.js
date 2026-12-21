'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../cardGamesCore');
const cards=s=>s.split(' ').map(x=>x==='JOKER'?{id:'oj1',v:0,suit:'🃏'}:{id:x,v:+x.slice(0,-1),suit:x.slice(-1)});
const board=(uid,top,mid,bot)=>({uid,name:uid,inHand:true,stack:1000,top:cards(top),mid:cards(mid),bot:cards(bot)});
const opponent=board('b','2♠ 3♠ 6♦','5♣ 5♠ 10♥ 4♣ 7♦','14♣ 14♥ 14♦ 10♣ 8♠');
const natural=board('a','2♣ 5♦ 8♥','9♦ 9♣ 3♥ 4♥ 7♣','12♠ 12♥ 12♦ 11♣ 11♠');
const double=board('a','2♣ 5♦ 8♥','9♦ 9♣ 9♥ 4♥ 4♦','12♠ 12♥ 12♦ 11♣ 11♠');
const wild=board('a','2♣ 5♦ 8♥','9♦ 9♣ 3♥ 4♥ 7♣','12♠ 12♥ JOKER 11♣ 11♠');
function settle(a,b=opponent){
 const t=C.newTable('ofc',{stake:10,rakePercent:0},'a','test',0);
 t.players={a:C.clone(a),b:C.clone(b)};
 C.ofcSettle(t,1);
 return {row:t.lastResults.rows.find(r=>r.uid==='a'),stack:t.players.a.stack};
}
test('Natural bottom full house earns six royalty points plus the won row',()=>{
 const {row,stack}=settle(natural);
 assert.equal(row.roy,6);assert.equal(row.pts,12);assert.equal(stack,1012);
});
test('Legal middle and bottom full houses receive twelve and six royalties',()=>{
 const {row,stack}=settle(double);
 assert.equal(row.roy,18);assert.equal(row.pts,24);assert.equal(stack,1024);
});
test('A joker making a full house retains its resolved rank after search',()=>{
 const result=C.ofcBoard(wild);
 assert.equal(result.foul,false);assert.equal(result.roy,6);assert.equal(result.b[0],6);
 assert.equal(result.resolved.oj1.v,12);
 assert.deepEqual(C.ofcEval5(wild.bot.map(c=>c.v===0?result.resolved[c.id]:c)),result.b);
 const {row,stack}=settle(wild);
 assert.equal(row.roy,6);assert.equal(row.pts,12);assert.equal(stack,1012);
});
test('Equal full house royalties offset; a weaker full house still earns its royalty',()=>{
 const other=board('b','2♠ 3♠ 6♦','5♣ 5♠ 10♥ 4♣ 7♦','13♣ 13♥ 13♦ 10♣ 10♦');
 const {row,stack}=settle(natural,other);
 assert.equal(row.roy,6);assert.equal(row.pts,1);assert.equal(stack,1001);
});
