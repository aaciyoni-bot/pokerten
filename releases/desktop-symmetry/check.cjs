const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2], 'utf8');
function evaluate(start, end, expression) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert(a >= 0 && b > a);
  return vm.runInNewContext(html.slice(a,b) + '\n' + expression);
}
const layouts = evaluate('const desktopPokerRail=', 'function PokerTable(',
  'Object.entries(desktopPokerSlots).map(([n, slots]) => [Number(n), slots.map(s => desktopPokerRail[s])])');
for (const [count, seats] of layouts) {
  assert.equal(seats.length, count);
  assert.equal(new Set(seats.map(([x,y]) => x+','+y)).size, count);
  assert.equal(seats[0][0],50);
  for (const [x,y] of seats) assert(seats.some(([mx,my])=>mx===100-x && my===y), 'Unpaired seat at '+count+' players');
}

const choosePot = evaluate('function tournamentPotPosition(', 'function placeTournamentPot(', 'tournamentPotPosition');
const box = (left,top,width,height) => ({left,top,width,height,right:left+width,bottom:top+height});
const field=box(0,0,1000,500), board=box(380,230,240,65), pot=box(430,193,140,30);
const blockedAbove=box(400,170,200,55), blockedBelow=box(395,296,210,110);
const next=choosePot(pot,board,field,[board,blockedAbove],true);
assert.equal(next.x + pot.width/2,500);
assert(next.y>=board.bottom);
assert.equal(choosePot(pot,board,field,[board,blockedAbove,blockedBelow],true),undefined);
assert(choosePot(pot,board,field,[board,blockedAbove,blockedBelow],false));
console.log('All desktop seat maps are symmetric. Central pot and compact header fallback passed.');
