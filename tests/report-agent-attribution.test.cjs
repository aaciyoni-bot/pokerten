'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const {JSDOM} = require('./ui/node_modules/jsdom');
const React = require('./ui/node_modules/react');
const {createRoot} = require('./ui/node_modules/react-dom/client');

test('personal play is counted once under the agent across report periods and exports', async () => {
  const dom = new JSDOM('<main></main>', {runScripts:'outside-only'});
  const w = dom.window;
  Object.assign(global, {window:w, document:w.document, IS_REACT_ACT_ENVIRONMENT:true});
  w.React = React;
  w.eval(fs.readFileSync(process.env.REPORT_CLIENT || require.resolve('../assets/js/clubculation.js'), 'utf8'));
  const root = createRoot(w.document.querySelector('main'));
  const agents = [{uid:'a',name:'Agency A'}, {uid:'b',name:'Agency B'}];
  const player = (uid,agentUid,result) => ({
    uid, name:uid, agentUid, winnings:Math.max(0,result), losses:Math.max(0,-result),
    result, rake:100, chips:1000
  });
  const players = [player('a','b',2500), player('b',null,-400), player('p','a',-600), player('d',null,500)];
  const cycle = {id:'current',status:'open',startAt:1000};
  const legacy = {role:'owner',legacy:true,cycle,cycles:[],legacyReport:{agents,players}};
  const journal = {
    role:'owner',active:true,cycle,cycles:[],agents:agents.map(a=>({agentId:a.uid,agentName:a.name})),
    details:players.map(p=>({playerId:p.uid,playerName:p.name,agentId:p.agentUid||'club',totals:p}))
  };
  try {
    for (const [i, data] of [legacy,{...legacy,dateRange:{fromAt:1000,toAt:3000}},journal].entries()) {
      for (const omitZeroResults of [false,true]) {
        const {sheets} = w.ClubculationWorkbook.buildReport(data,{clubId:'c',userId:'owner',omitZeroResults});
        const sheet = name=>sheets.find(s=>s.name===name);
        const ids = s=>Array.from(s.rows,r=>r[s.columns.findIndex(c=>c.key==='id')]).sort();
        assert.deepEqual(ids(sheet('Agency A')),['a','p']);
        assert.deepEqual(ids(sheet('Agency B')),['b']);
        assert.deepEqual(ids(sheet('Direct  no agent')||sheets.find(s=>s.notes[0].endsWith('Direct / no agent — Player details'))),['d']);
        assert.deepEqual(ids(sheet('Players')),['a','b','d','p']);
        assert.equal(sheet('Agents').totals[sheet('Agents').columns.findIndex(c=>c.key==='result')],20);
      }
      await React.act(async()=>root.render(React.createElement(w.PokerClubculation.Office,{
        key:i, user:{uid:'owner',role:'manager'},clubId:'test',clubName:'Test',
        initialSummary:true,call:async()=>data,onBack(){}
      })));
      const select = w.document.querySelector('.cc-summary-filter select');
      for(const [id,expected] of [['a',['a','p']],['b',['b']],['club',['d']]]) {
        await React.act(()=>{select.value=id;select.dispatchEvent(new w.Event('change',{bubbles:true}));});
        assert.deepEqual(Array.from(w.document.querySelectorAll('.cc-summary tbody tr'),r=>r.cells[0].textContent).sort(),expected);
      }
    }
  } finally { await React.act(()=>root.unmount());dom.window.close(); }
});
