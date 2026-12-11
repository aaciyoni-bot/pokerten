'use strict';
const {test} = require('node:test');
const {Script} = require('node:vm');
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

test('dealer choice follows the chooser inside the portrait alongside the dealer button', () => {
  const html = englishEntry(readFileSync(require.resolve('../index.html'), 'utf8'), 449);
  const marker = html.indexOf("className:'poker-dc-marker'");
  assert.ok(marker >= 0);
  assert.equal(html.indexOf("className:'poker-dc-marker'", marker + 1), -1);
  const start = html.lastIndexOf('React.createElement("div", {', marker);
  const end = html.indexOf(', React.createElement("div", {', marker);
  const portrait = html.slice(start, end);
  const render = new Script('(' + portrait + ')');
  const React = {createElement: (tag, props, ...children) => ({tag, props, children})};
  for (const isDealerChoice of [false, true]) for (const dcUid of ['me', 'other']) {
    const node = render.runInNewContext({
      React, setts:{isDealerChoice}, gs:{dcUid, dealerUid:'me'}, p:{uid:'me'},
      isMe:true, isTurn:false, isWinner:false, godLeading:false, avatarUrl:()=>''
    });
    assert.match(node.props.className, /\bplayer-pod\b/);
    const badges = node.children.filter(child => child?.props?.className === 'poker-dc-marker');
    assert.equal(badges.length, Number(isDealerChoice && dcUid === 'me'));
    assert.ok(node.children.some(child => child?.props?.className === 'poker-dealer-marker'));
  }
});
