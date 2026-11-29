'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const ui=createRequire(path.join(__dirname,'ui/package.json'));
const React=ui('react');
const {JSDOM}=ui('jsdom');
const {englishEntry}=require('../scripts/locales/english.cjs');

test('the release puts one voluntary reveal beside chat and handles busy, retry and confirmed states', async () => {
  const html=englishEntry(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),require('../assets/release.json').version);
  assert.doesNotMatch(html,/className: "poker-show-hand/);
  assert.match(html,/title: "Table chat"[^]{0,450}gs\.phase === 'showdown'[^]{0,350}React\.createElement\(ShowHandButton/);
  const js=html.slice(html.indexOf('function ShowHandButton('),html.indexOf('function AnimatedPotAward('));
  const dom=new JSDOM('<div id="root"></div>',{url:'https://example.test',runScripts:'outside-only'});
  global.window=dom.window;
  global.document=dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT=true;
  dom.window.React=React;
  const Control=dom.window.eval('('+js.trim()+')');
  const root=ui('react-dom/client').createRoot(document.getElementById('root'));
  let sends=0,errors=0,settle;
  const render=shown=>React.act(()=>root.render(React.createElement(Control,{
    shown,count:6,onShow:()=>{sends++;return new Promise((resolve,reject)=>{settle={resolve,reject};});},
    reportError:()=>{errors++;}
  })));
  try {
    await render(false);
    const button=document.querySelector('button');
    assert.match(button.getAttribute('aria-label'),/all 6/);
    await React.act(()=>{button.click();button.click();});
    assert.equal(sends,1);
    assert.equal(button.disabled,true);
    await React.act(()=>settle.reject(new Error('offline')));
    assert.equal(errors,1);
    assert.equal(button.disabled,false);
    await React.act(()=>button.click());
    await React.act(()=>settle.resolve());
    await render(true);
    assert.equal(document.querySelector('button'),null);
    assert.match(document.querySelector('.poker-footer-shown').textContent,/SHOWN/);
  } finally {await React.act(()=>root.unmount());dom.window.close();}
});

test('a participant sees the real publication state even while the private card listener reconnects', () => {
  const html=englishEntry(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),414);
  const start=html.indexOf('function showdownHand('),end=html.indexOf('function ShowHandButton(');
  const state=require('node:vm').runInNewContext('('+html.slice(start,end).trim()+')');
  const cards=Array(6).fill({val:'A',suit:'♣'}),seat={status:'active',cardCount:6,cards:[]};
  const game={phase:'showdown'};
  assert.equal(state({...seat,mucked:true},game,true).shown,false);
  assert.equal(state({...seat,cards},game,true).shown,true);
  assert.equal(state({...seat,status:'folded',cards},game,false).shown,false);
  assert.equal(state({...seat,status:'folded',reveal:true,cards},game,true).shown,true);
  assert.equal(state(seat,{...game,earlyWin:true},true).count,6);
  for (const p of [null,{...seat,status:'sitout'},{...seat,left:true},{...seat,cardCount:0}])
    assert.equal(state(p,game,true),null);
  assert.equal(state(seat,{phase:'preflop'},true),null);
});

test('a preflop folder can opt to show only once the entire hand ends, including a timeout fold', () => {
  const E=require('../functions/pokerEngine').__engineInternals;
  const view=require('../functions/pokerPlayerView');
  const html=englishEntry(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),require('../assets/release.json').version);
  const state=require('node:vm').runInNewContext('('+html.slice(html.indexOf('function showdownHand('),html.indexOf('function ShowHandButton(')).trim()+')');
  for (const auto of [false,true]) {
    const s={id:'fixture',settings:{blinds:1,baseGameType:'Omaha 6',rakePercent:0},players:{},
      gameState:{phase:'waiting'},table:{clubId:'main',history:[],handCount:0},raw:{},priv:{},deck:null,now:1700000000000,effects:[]};
    for(let i=0;i<5;i++){
      const uid='p'+i;s.players[uid]={uid,name:uid,seatIndex:i,stack:100,bet:0,status:'active',sitOut:i===4,cards:[],cardCount:0};
    }
    assert.equal(E.startHand(s),'dealt');
    const hero=s.gameState.activeTurnUid;
    assert.equal(s.players[hero].bet,0);
    s.players[hero].missed=1;
    E.applyAction(s,hero,'fold',undefined,auto);
    assert.equal(s.players[hero].status,'folded');
    const footer=uid=>state(view.actionUpdate(s).players[uid],s.gameState,true);
    for(let turns=0;s.gameState.phase!=='showdown';turns++){
      assert.ok(turns<40);assert.equal(footer(hero),null);
      assert.equal(view.actionUpdate(s).players[hero].cards.length,0);
      E.applyAction(s,s.gameState.activeTurnUid,'call',undefined,false);
    }
    assert.equal(s.priv[hero].length,6);
    assert.equal(footer(hero).count,6);
    assert.equal(footer(hero).shown,false);
    assert.equal(footer('p4'),null);
    assert.equal(view.actionUpdate(s).players[hero].cards.length,0);
  }
});
