'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2], 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('function PokerTable('))[1];
new vm.Script(script);
const source = script.slice(script.indexOf('function placeIPhoneTournamentRows('), script.indexOf('function positionPokerCommunity('));
const place = vm.runInNewContext('(' + source.trim() + ')');
assert(html.includes('id="iphone-tournament-rail"') && html.includes('content="445"'));
for (const count of [8, 9]) {
  for (const height of [490, 680]) {
    const offsets = new Map();
    const seats = Array.from({length: count}, (_, slot) => {
      const row = Math.min(slot, count - 1 - slot, 3);
      const plaque = {top:100, height:slot === count-3 ? 65 : 46};
      const card = {width:42, height:45, top:51, bottom:96};
      return {dataset:{iphoneRow:String(row)}, querySelector:()=>({getBoundingClientRect:()=>plaque}),
        querySelectorAll:()=>[{getBoundingClientRect:()=>card}]};
    });
    let headerPot = false;
    const board = {offsetHeight:56, getBoundingClientRect(){
      const y = parseFloat(offsets.get('--iphone-board-center'));
      return {top:y-28,bottom:y+28};
    }};
    const table = {getBoundingClientRect:()=>({top:0,height}), querySelectorAll:()=>seats,
      querySelector:q=>({'.poker-board':board,'.poker-total-pot':{offsetHeight:32}}[q] || null),
      style:{setProperty:(k,v)=>offsets.set(k,v)}, toggleAttribute:(k,v)=>{headerPot=v;}};
    place(table);
    const positions = [3,2,1,0].map(i=>parseFloat(offsets.get('--iphone-row-'+i)));
    assert(positions[0] >= 49);
    for (let i=1;i<4;i++) assert(positions[i]-positions[i-1] >= 95);
    assert(positions[3]+46 <= height);
    assert.equal(headerPot, height === 490);
    const first = [...offsets];
    place(table);
    assert.deepEqual([...offsets], first);
  }
}
console.log('Compiled application and repeat placement of 8/9 seats verified.');
