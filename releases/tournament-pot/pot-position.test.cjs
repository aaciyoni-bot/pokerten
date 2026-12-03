const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'pot-position.js'), 'utf8'), context);
const {tournamentBoardShift, tournamentPotPosition} = context;
function rect(left, top, width, height) {
  return {left, top, width, height, right:left+width, bottom:top+height};
}

test('18,000 pot and flop stay centered and clear of the folded top seat and the local hand', () => {
  const pot = rect(566.5, 244.4, 147, 29.3), board = rect(519.2, 280.7, 241.5, 64.3);
  const field = rect(157, 55, 966, 575);
  const plaque = rect(561, 196.8, 158, 59.8), fold = rect(567, 238.7, 146, 14);
  const hand = rect(565, 382, 150, 106);
  const rows = [{rect:pot,gap:16},{rect:board,gap:6}];
  const shift = tournamentBoardShift(rows, [plaque,fold,hand], field, 45);
  assert.ok(shift > 0);
  assert.ok(pot.top + shift >= plaque.bottom+16-1e-8);
  assert.ok(board.bottom + shift <= hand.top-6);
  assert.equal(tournamentBoardShift(rows, [rect(561,196.8,158,30)], field, 45), 0);
});

test('a fully blocked central column can use a free slot beside the board', () => {
  const field = rect(0,0,1000,420), board = rect(390,220,220,65), pot = rect(440,180,120,32);
  const blockers = [rect(385,32,230,176),rect(400,289,200,125)];
  assert.equal(tournamentBoardShift([{rect:pot,gap:16},{rect:board,gap:6}], blockers, field, 48), null);
  const obstacles = [...blockers, board];
  const point = tournamentPotPosition(pot, board, field, obstacles);
  assert.ok(point);
  assert.ok(point.x+pot.width <= board.left || point.x >= board.right);
  assert.ok(point.y >= board.top && point.y+pot.height <= board.bottom);
});

test('a full playing surface requests the reserved tournament header slot', () => {
  const field = rect(0,0,320,400);
  assert.equal(tournamentPotPosition(rect(90,180,140,30),rect(65,220,190,40),field,[field]), undefined);
});
