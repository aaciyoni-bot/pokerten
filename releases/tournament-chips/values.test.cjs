const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');
const code = readFileSync(join(__dirname, 'values.js'), 'utf8');
const chips = vm.runInNewContext(code + '\ntournamentChipValues');

test('300/600 tournament blinds stay small next to a raise and a full starting stack', () => {
  const counts = [300, 600, 2100, 30000].map(amount => chips(amount, 100).length);
  assert.deepEqual(Array.from(chips(300, 100)), [10000, 10000, 10000]);
  assert.deepEqual(counts.slice(0, 3), [3, 6, 9]);
  assert(counts[3] > counts[2]);
});

test('each set of denominations adds up to the original amount, including legacy fractions', () => {
  for (const unit of [1, 10, 100, 250, 2500]) {
    for (const amount of [.01, .05, .99, 1, 37, 299.99, 300, 3000, 36250.01, 40099.99, 1000000, 12_345_678.90]) {
      const values = chips(amount, unit);
      assert(values.length > 0 && values.length <= 32);
      assert(values.every(v => v > 0 && Number.isSafeInteger(v)));
      assert.equal(values.reduce((a,b) => a+b, 0), Math.round(amount*100));
    }
  }
  for (const amount of [-1, 0, NaN, Infinity]) assert.equal(chips(amount, 100).length, 0);
});
