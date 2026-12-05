'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2], 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('function PokerTable('))[1];
new vm.Script(script);
const version = Number(process.argv[3] || 447);
assert(html.includes(`<meta name="app-version" content="${version}">`));
const layout = script.slice(script.indexOf('const iPhoneOmahaSeats ='), script.indexOf('function positionPokerCommunity('));
const {slots, place} = vm.runInNewContext(layout + '\n({slots:iPhoneOmahaSeats, place:anchorIPhoneOmahaHands})', {
  getComputedStyle:() => ({visibility:'visible'})
});
const properties = () => {
  const values = new Map();
  return {setProperty:(key, value) => values.set(key, value), getPropertyValue:key => values.get(key) || ''};
};
const box = (top, height) => ({top,bottom:top + height,height});
const node = getBoundingClientRect => ({offsetWidth:30,getBoundingClientRect});

for (const lineup of Object.values(slots)) {
  assert.equal(new Set(lineup).size,lineup.length);
  if (version >= 448) assert.equal(lineup[0],30);
}
for (const count of [5,6]) {
  const width=390, height=720, seats=[], style=properties();
  const board=node(() => box(parseFloat(style.getPropertyValue('--omaha-board-y')) || height/2, 65));
  const pot=node(() => box(board.getBoundingClientRect().top-39,32));
  const community={style,querySelectorAll:() => [board],querySelector:s => s === '.poker-total-pot' ? pot : null};
  const room={querySelector:s => s.includes('tools') ? node(() => box(0,40)) : node(() => box(height-32,32)),hasAttribute:()=>false};
  const field={querySelector:s => s.includes('community') ? community : null,closest:() => room,querySelectorAll:() => seats,toggleAttribute:()=>{}};
  let active, result;
  for (const [i, slot] of slots[count].entries()) {
    const seatStyle=properties(), fanStyle=properties();
    const plaque=node(() => box(parseFloat(seatStyle.getPropertyValue('--omaha-y')) || 0, active===i ? 64 : 46));
    const card=node(() => {
      const h=i===0?98:49;
      return box(plaque.getBoundingClientRect().top-h+4+(parseFloat(fanStyle.getPropertyValue('--omaha-card-y')) || -6),h);
    });
    const fan={style:fanStyle,querySelectorAll:()=>Array(6).fill(card)};
    const resultLabel=node(() => box(plaque.getBoundingClientRect().bottom+2,15));
    seats.push({style:seatStyle,dataset:{omahaSlot:slot},classList:{contains:()=>i===0},querySelector:s=>s.includes('plaque')?plaque:fan,
      querySelectorAll:()=>result?[resultLabel]:[],card,plaque});
  }
  let centers;
  for (const turn of [0,2,1,undefined,0]) {
    active=turn; result=turn===undefined;
    place(field,{width,height,top:0});
    const next=seats.map(s=>s.style.getPropertyValue('--omaha-x'));
    if (centers) assert.deepEqual(next,centers);
    centers=next;
    if (version >= 448) {
      assert(parseFloat(centers[0]) < width * .30);
      if (count === 6) {
        const y = i => parseFloat(seats[i].style.getPropertyValue('--omaha-y'));
        assert(y(2) > y(3) && y(4) === y(2));
        assert(y(1) === y(5) && y(1) > y(2));
      }
    }
    for (const {card,plaque} of seats) {
      const c=card.getBoundingClientRect(),p=plaque.getBoundingClientRect(),b=board.getBoundingClientRect();
      assert(Math.abs(p.top-c.bottom-5)<.02);
      assert(c.bottom<=b.top || c.top>=b.bottom);
      assert(p.bottom<=b.top || p.top>=b.bottom);
    }
    const y=style.getPropertyValue('--omaha-board-y');
    place(field,{width,height,top:0});
    assert.equal(style.getPropertyValue('--omaha-board-y'),y);
  }
}
console.log('Stable Omaha seat anchors on turn changes, showdown and repeat layouts passed.');
