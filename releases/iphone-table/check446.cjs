'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const page = fs.readFileSync(process.argv[2], 'utf8');
const app = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].find(match => match[1].includes('function PokerTable('))[1];
new vm.Script(app);
assert(page.includes('<meta name="app-version" content="446">'));
const start = app.indexOf('function placeIPhoneTournamentRows(');
const end = app.indexOf('function positionPokerCommunity(', start);
const place = vm.runInNewContext('(' + app.slice(start, end).trim() + ')');

// The 390 × 790 viewport leaves a 622px felt. Full reveal adds a result
// below every seat, and the wrapped all-in action makes one row taller.
for (const count of [8, 9]) {
  const props = new Map();
  const attrs = new Set();
  let height = 622;
  let revealed = true;
  const board = {getBoundingClientRect() {
    const center = props.get('--iphone-board-center') || 0;
    return {top:center - 35.5, bottom:center + 35.5, height:71};
  }};
  const rect = (top, height) => ({top, bottom:top + height, height, width:56});
  const part = read => ({getBoundingClientRect:read});
  const seats = Array.from({length:count}, (_, slot) => {
    const row = Math.min(slot, count - 1 - slot, 3);
    const plaqueHeight = slot === count - 3 ? 68 : 56;
    const plaque = () => rect(props.get('--iphone-row-' + row) || 0, plaqueHeight);
    const above = slot === 0 ? 76 : 50;
    const card = () => rect(plaque().top + (attrs.has('data-iphone-side-hands') && (row === 1 || row === 2) ? 2 : -above), above - 6);
    const result = () => rect(plaque().bottom + 3, 18);
    return {dataset:{iphoneRow:row}, querySelector:() => part(plaque),
      querySelectorAll:() => revealed ? [part(card), part(result)] : [part(card)], plaque, card, result};
  });
  const field = {
    getBoundingClientRect:() => ({height, top:0}),
    querySelectorAll:() => seats,
    querySelector:selector => ({
      '.poker-board':board,
      '.poker-total-pot':{offsetHeight:36},
      '.poker-result-meta:not(:empty)':revealed && {}
    })[selector],
    style:{setProperty:(key, value) => props.set(key, parseFloat(value))},
    setAttribute:key => attrs.add(key),
    toggleAttribute:(key, value) => value ? attrs.add(key) : attrs.delete(key)
  };
  function checkSpace() {
    place(field);
    const box = board.getBoundingClientRect();
    for (const seat of seats) {
      const parts = [seat.card(), seat.plaque()];
      if (revealed) parts.push(seat.result());
      for (const p of parts) {
        assert(p.top >= -.02 && p.bottom <= height + .02);
        assert(p.bottom <= box.top - 5.98 || p.top >= box.bottom + 5.98);
      }
    }
    const previous = [...props];
    place(field);
    assert.deepEqual([...props], previous);
  }
  checkSpace();
  assert(attrs.has('data-iphone-side-hands'));
  height = 760;
  checkSpace();
  assert(!attrs.has('data-iphone-side-hands'));
  height = 622;
  revealed = false;
  checkSpace();
  assert(!attrs.has('data-iphone-side-hands'));
}
console.log('Showdown clearance, resize and return to an active hand passed.');
