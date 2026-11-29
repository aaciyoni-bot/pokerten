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
