'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {englishEntry} = require('../scripts/locales/english.cjs');

test('the mobile plaque and desktop seat reuse one availability renderer', () => {
  const html = englishEntry(readFileSync(require.resolve('../index.html'), 'utf8'), 412);
  const status = html.slice(html.indexOf('const seatStatus ='), html.indexOf('desktopTable && seatStatus'));
  for (const state of ['p.sitOut &&', 'p.sitOutNext', 'p.lastSeen', 'p.leaveReq']) {
    assert.ok(status.includes(state), state);
  }
  assert.ok(html.includes("!desktopTable && React.createElement('div',{className:'poker-seat-availability', dir:'ltr'},seatStatus)"));
  assert.equal(englishEntry(html, 412), html);
});
