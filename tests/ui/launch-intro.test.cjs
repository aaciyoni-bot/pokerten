'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {englishEntry} = require('../../scripts/locales/english.cjs');
const {version} = require('../../assets/release.json');
const source = fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
const html = englishEntry(source, version);
assert.equal(englishEntry(html, version), html, 'packaging twice keeps one launch screen');
const dom = new JSDOM(html);
const screen = dom.window.document.querySelector('#root > .pokerten-launch');
assert.equal(screen.textContent.trim(), 'BY Orizis Technology');
assert.equal(screen.querySelector('img').alt, 'POKERTEN');
assert.equal(screen.querySelector('img').getAttribute('src'), 'assets/brand/pokerten-launch-wordmark.png');
assert.equal(dom.window.document.querySelector('#orizis-intro, [data-intro-skip], [data-intro-sound]'), null);
assert.doesNotMatch(html,/pokerten-orizis-intro\.mp4|pokerten-desktop-394\.mp4|className:'blue-launch-icon'|className:'login-icon'/);
const boot = html.slice(html.indexOf('function PokerLaunchBrand('), html.indexOf('root.render(React.createElement(PokerLaunch))'));
const states=[], effects=[];
const React={createElement:(type,props,...children)=>({type,props,children})};
let index=0, response, poll;
const window={fb:{fx:async()=>{if(response instanceof Error)throw response;return response;}},addEventListener(){},removeEventListener(){}};
const App=function App(){};
const launch=new Function('window','React','App','useState','useEffect','setInterval','clearInterval',boot+';return PokerLaunch;')(
  window,React,App,initial=>{const key=index++;if(!(key in states))states[key]=initial;return [states[key],v=>{states[key]=v;}];},
  f=>{if(!effects.length)effects.push(f);}, f=>{poll=f;return 1;},()=>{});
function draw(){index=0;return launch();}
(async()=>{
  const pending=draw();assert.equal(pending.props.notice,'');
  const brand=pending.type(pending.props);
  assert.equal(brand.children[0].props.dangerouslySetInnerHTML.__html,screen.querySelector(".launch-brand").innerHTML);
  response={available:false};effects[0]();await new Promise(setImmediate);
  assert.match(draw().props.notice,/update is being installed/i);
  response=Error('offline');await poll();assert.match(draw().props.notice,/retry/i);
  response={available:true};await poll();assert.equal(draw().type,App);
  console.log('PASS single static launch on initial paint, connection, retry and entry.');
  dom.window.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
