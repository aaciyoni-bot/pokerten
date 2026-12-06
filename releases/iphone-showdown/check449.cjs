'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(text => text.includes('function PokerTable('));
new vm.Script(script);
assert(html.includes('<meta name="app-version" content="449">'));

const start = script.indexOf('function tournamentBoardShift(');
const end = script.indexOf('function positionTournamentBets(', start);
const fit = vm.runInNewContext(script.slice(start, end) + '\ntournamentBoardShift');
const shape = (top, bottom) => ({left:100,right:200,top,bottom});
const board = [{rect:shape(280,340),gap:3}];
const surface = {top:0,bottom:640};
// Only spaces beyond the seats are open. Reject those empty spaces even
// though they fit the board geometrically, and retain the central anchor.
assert.equal(fit(board,[shape(170,450)],surface,640,-42,64),null);
assert.equal(fit(board,[shape(343,490)],surface,640,-42,64),0);
assert.equal(fit(board,[shape(335,490)],surface,640,-42,64),-8);

// Exercise the actual placement with an initially displaced community, a
// hidden paid pot, and an additional measurable board in a split runout.
const place = fs.readFileSync(__dirname + '/board.js','utf8');
assert(script.includes(place));
for (const startY of [-320,0,625]) for (const split of [false,true]) {
  let y = startY;
  const node = offset => ({offsetWidth:90,getBoundingClientRect:()=>shape(y+offset,y+offset+50)});
  const boards = [node(0),...(split?[node(53)]:[])];
  const rect = n => n.getBoundingClientRect();
  const boardBoxes = boards.map(rect);
  const pot = node(-45), tools = {offsetWidth:100,getBoundingClientRect:()=>shape(0,87)};
  const context = {rect, boards, boardBoxes, box:{top:boardBoxes[0].top}, top:90,bottom:600,upper:195,lower:415,
    surface:{top:0,height:640}, seats:[], visible:n=>n?.offsetWidth && n!==pot, tools,pot,headerPot:false,chips:null,
    community:{getBoundingClientRect:()=>shape(y,y+50),style:{setProperty:(k,v)=>{y=parseFloat(v);}}},
    tournamentBoardShift:fit};
  vm.runInNewContext(place,context);
  for (const b of boards) {
    assert(rect(b).top > 195 && rect(b).bottom < 415);
  }
}
console.log('Checked central board placement after payout, the toolbar boundary and split runouts.');
