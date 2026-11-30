'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {pinPokerHeroFan} = require('../scripts/locales/hand-clearance.cjs');

const field = {left:0, right:390, top:60, bottom:810, width:390};

test('the Omaha fan aligns above the player plaque using the outer card corners', () => {
  const plaque = {left:24, right:164, top:648};
  const cards = {left:11, right:171, top:554, bottom:638};
  const target = {left:14, right:174, top:559, bottom:643, scale:1};
  assert.deepEqual(pinPokerHeroFan(plaque,cards,field),target);

  // Base styles may translate the uncorrected fan when the side seats change.
  const translated = {left:61, right:221, top:568, bottom:652};
  assert.deepEqual(pinPokerHeroFan(plaque,translated,field),target);
});

test('an edge seat keeps its entire fan visible without shrinking', () => {
  const cards = {left:0, right:160, top:0, bottom:84};
  assert.deepEqual(pinPokerHeroFan({left:0,right:100,top:648},cards,field),
    {left:5,right:165,top:559,bottom:643,scale:1});
});
