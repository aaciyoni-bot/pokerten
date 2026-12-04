'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {randomInt, randomUUID} = require('node:crypto');
const {createRequire} = require('node:module');
const requireUI = createRequire(require.resolve('../../tests/ui/package.json'));
const {JSDOM} = requireUI('jsdom');
const [entryPath, authPath] = process.argv.slice(2);
const html = fs.readFileSync(entryPath, 'utf8');
const auth = fs.readFileSync(authPath, 'utf8');
const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('function AuthView('))[1];
new vm.Script(inline);
assert(!auth.includes('pkPinRegister'));
const view = inline.slice(inline.indexOf('function AuthView('), inline.indexOf('function LeadersView('));
const original = 'https://pokerten.example/?invite=test';
const dom = new JSDOM('<div id="root"></div>', {url: original, runScripts: 'outside-only'});
const w = dom.window;
global.window = w;
global.document = w.document;
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = requireUI('react');
const {createRoot} = requireUI('react-dom/client');
Object.assign(w, {React, useState: React.useState, useRef: React.useRef});
const commands = [], tokens = [], token = randomUUID();
w.fb = {auth: {currentUser: null}, fx: async (name, data) => {
  commands.push({name, data});
  return {token};
}, signInCode: async value => tokens.push(value)};
w.eval(auth);
w.eval(view + '; window.Entry = AuthView;');
const app = createRoot(w.document.getElementById('root'));
const controls = selector => [...w.document.querySelectorAll(selector)];
const labels = selector => controls(selector).map(el => el.textContent);
async function display(url) {
  dom.reconfigure({url});
  await React.act(() => app.render(React.createElement(w.Entry, {key:url})));
}
async function fill(index, value) {
  await React.act(() => {
    const input = controls('input')[index];
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new w.Event('input', {bubbles:true}));
  });
}
(async () => {
  await display(original);
  assert.deepEqual(labels('button'), ['Continue with Google', 'Play as a Guest']);
  assert.equal(controls('input').length, 0);
  const help = w.document.querySelector('footer a').href;
  await React.act(() => controls('button')[1].click());
  assert.deepEqual(controls('input').map(input => input.autocomplete), ['nickname']);
  assert.deepEqual(labels('button'), ['Enter lobby', 'Back']);
  assert.equal(controls('a').length, 0);
  assert.doesNotMatch(w.document.body.textContent, /code|recover/i);
  await React.act(() => controls('button')[1].click());
  assert.deepEqual(labels('button'), ['Continue with Google', 'Play as a Guest']);
  await display(help);
  assert.equal(w.document.querySelector('h1').textContent, 'Access your existing account');
  assert.deepEqual(labels('label'), ['Player ID', 'Personal code']);
  assert.deepEqual(labels('button'), ['Sign in']);
  assert.deepEqual(labels('a'), ['Back']);
  assert.doesNotMatch(w.document.body.textContent, /new player|register|create/i);
  const id = 'P' + randomInt(100000000, 1000000000), pin = String(randomInt(10000000, 100000000));
  await fill(0, id.toLowerCase());
  await fill(1, pin);
  await React.act(async () => w.document.querySelector('form').dispatchEvent(new w.Event('submit', {bubbles:true, cancelable:true})));
  assert.deepEqual(JSON.parse(JSON.stringify(commands)), [{name:'pkPinLogin', data:{loginId:id,pin}}]);
  assert.deepEqual(tokens, [token]);
  const back = controls('a')[0].href;
  assert.equal(back, original);
  await display(back);
  assert.deepEqual(labels('button'), ['Continue with Google', 'Play as a Guest']);
  await React.act(() => app.unmount());
  console.log('Verified landing, guest-only nickname, existing-account sign-in, and both return paths.');
})().catch(e => {console.error(e);process.exitCode=1;}).finally(() => w.close());
