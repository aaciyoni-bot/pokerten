'use strict';
// Run on the patched generated web/OTA index.html, not the legacy main index.
const fs=require('node:fs'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
const block=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
const score=Function(block('const OFC_ALL52 =','const ofcHandName =')+'\n'+block('function ofcScore510(','const ofcSeatKey510=')+'\nreturn ofcScore510')();
const cards=s=>s.split(' ').map(x=>x==='JOKER'?{id:'oj1',v:0,suit:'🃏'}:{id:x,v:+x.slice(0,-1),suit:x.slice(-1)});
const a={id:'a',top:cards('2♣ 5♦ 8♥'),mid:cards('9♦ 9♣ 3♥ 4♥ 7♣'),bot:cards('12♠ 12♥ JOKER 11♣ 11♠')};
const b={id:'b',top:cards('2♠ 3♠ 6♦'),mid:cards('5♣ 5♠ 10♥ 4♣ 7♦'),bot:cards('14♣ 14♥ 14♦ 10♣ 8♠')};
const rows=[{id:'a',foul:false,roy:6,pts:12,stack:1012},{id:'b',foul:false,roy:0,pts:-12,stack:988}];
const world=score(rows,[a,b],1);
assert.equal(world.a.details,true);assert.equal(world.a.bot,7);assert.equal(world.a.total,12);
const club=score(rows.map(({id,...r})=>({uid:id,...r,money:r.pts})),[a,b].map(({id,...p})=>({uid:id,...p})),1);
assert.equal(club.a.details,true);assert.equal(club.a.bot,7);assert.equal(club.a.total,12);
console.log('OFC natural/royalty resolver: joker full house, World/club breakdown passed');
