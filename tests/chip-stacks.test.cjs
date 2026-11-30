'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pokerChipValues,pokerChipColor}=require('../scripts/locales/chip-presentation.cjs');
test('chip layers grow with the stake, total exact cents, and stay bounded on small tables',()=>{
  for (const unit of [.01,.05,.5,1,50,1000]) {
    let count=0;
    for (const amount of [.01,.05,.09,.1,.49,.5,.99,1,2,3.76,4.99,5,10,16.92,24.99,25,50,100,500,1000,1e5,5e7,1e11]) {
      const chips=pokerChipValues(amount,unit);
      assert(chips.length>=count && chips.length<=32);
      assert(chips.every(c=>Number.isInteger(c)&&c>0));
      assert.equal(chips.reduce((a,b)=>a+b,0),Math.round(amount*100));count=chips.length;
    }
  }
  assert.equal(pokerChipValues(1,1).length,1);
  assert(pokerChipValues(25).length>8);
  assert(pokerChipValues(100).length>pokerChipValues(25).length);
  assert(new Set(pokerChipValues(100).map(pokerChipColor)).size>=3);
  for (const amount of [0,-1,NaN,Infinity]) assert.deepEqual(pokerChipValues(amount),[]);
});
