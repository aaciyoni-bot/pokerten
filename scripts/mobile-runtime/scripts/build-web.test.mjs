import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { nativeHtml, replaceOnce, buildWeb } from './build-web.mjs';

test('native changes do not silently succeed when web structure changes', () => {
  assert.throws(() => replaceOnce('missing', 'marker', 'x'));
  assert.throws(() => replaceOnce('marker marker', 'marker', 'x'));
});
test('packaged app has local executable dependencies and excludes server files', async () => {
  // Correct source is repository root, two levels above mobile/scripts.
  const source = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
  const transformed = nativeHtml(source);
  assert.match(transformed, /pwaInstalledThisRuntime = true/);
  assert.match(transformed, /assets\/js\/native-update\.js/);
  assert.equal(transformed.includes('src="assets/js/app-update.js'), false);
  await buildWeb();
  const html = await readFile(new URL('../www/index.html', import.meta.url), 'utf8');
  for (const orientation of ['portrait', 'landscape']) {
    const strip = 'assets/design/rail-led-' + orientation + '.svg';
    assert.ok(html.includes(strip));
    assert.deepEqual(await readFile(new URL('../www/' + strip, import.meta.url)),
      await readFile(new URL('../../' + strip, import.meta.url)));
  }
  assert.ok(html.includes('function pokerChipValues('));
  const chipCss='assets/css/poker-chip-stacks.css';
  assert.ok(html.includes(chipCss+'?v='));
  assert.deepEqual(await readFile(new URL('../www/'+chipCss,import.meta.url)),await readFile(new URL('../../'+chipCss,import.meta.url)));
  assert.doesNotMatch(html, /<script[^>]+src="https?:/);
  assert.match(html, /src="vendor\/firebase.js"/);
  // Literal image paths in React must exist inside the app, not just on the website.
  const images = [...html.matchAll(/src:\s*['"]([^'"]+\.(?:png|webp|svg|jpe?g))['"]/g)].map(match => match[1]).filter(src => !/^https?:/.test(src));
  for (const src of new Set(images)) assert.ok((await readFile(new URL('../www/' + src, import.meta.url))).length, 'Missing packaged image: ' + src);
  const release = JSON.parse(await readFile(new URL('../../assets/release.json', import.meta.url), 'utf8'));
  assert.equal(html.match(/<meta name="app-version" content="(\d+)">/)?.[1], String(release.version));
  const wordmark = 'assets/brand/pokerten-launch-wordmark.png';
  assert.ok(html.includes(wordmark) && html.includes('BY Orizis Technology'));
  assert.doesNotMatch(html, /pokerten-orizis-intro\.mp4|pokerten-desktop-394\.mp4|className:'blue-launch-icon'/);
  assert.deepEqual(await readFile(new URL('../www/' + wordmark, import.meta.url)),
    await readFile(new URL('../../' + wordmark, import.meta.url)));
  const updater = await readFile(new URL('../www/assets/js/native-update.js', import.meta.url), 'utf8');
  assert.doesNotMatch(updater, /serviceWorker|location\.replace/);
  assert.match(updater, /play\.google\.com\/store\/apps\/details\?id=com\.orizis\.pokerten/);
  assert.doesNotMatch(html,/data-language-choice|hebrew-labels|poker-auth\.he\.js/);
  const recovery=await readFile(new URL('../www/he.html',import.meta.url),'utf8');
  assert.equal(recovery,await readFile(new URL('../../scripts/locales/recover.html',import.meta.url),'utf8'));
  const files = await readdir(new URL('../www/', import.meta.url));
  assert.deepEqual(files.sort(), ['account-deletion.html', 'assets', 'he.html', 'index.html', 'manifest.json', 'privacy.html', 'vendor']);
  assert.match(html, /href:"account-deletion.html"/);
  const deletion = await readFile(new URL('../www/account-deletion.html', import.meta.url), 'utf8');
  const originalDeletion = await readFile(new URL('../account-deletion.html', import.meta.url), 'utf8');
  const contact = originalDeletion.match(/mailto:[^"'\s>]+/);
  assert.ok(contact && deletion.includes(contact[0]));
  assert.match(deletion, /Nothing is submitted until you send the email/);
  assert.equal(await readFile(new URL('../../index.html', import.meta.url), 'utf8'), source);
});

test('Android acknowledges a locally booted screen while the server connection is pending',async()=>{
  const {runInNewContext}=await import('node:vm');
  const source=await readFile(new URL('../../index.html',import.meta.url),'utf8');
  const start=nativeHtml(source).split('function PokerLaunch(){')[1].split('root.render(')[0];
  const events=new EventTarget(),cleanups=[];let acknowledgements=0;
  const window={addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events),
    PokerAppUpdate:{shellReady:()=>{acknowledgements++;}}};
  runInNewContext('function PokerLaunch(){'+start+'\nPokerLaunch();',{
    window,useEffect:f=>cleanups.push(f()),useState:x=>[x,()=>{}],setInterval:()=>1,clearInterval:()=>{},
    React:{createElement:()=>({})}
  });
  assert.equal(acknowledgements,0);
  window.fb={fx:()=>new Promise(()=>{})};
  events.dispatchEvent(new Event('firebase-ready'));
  assert.equal(acknowledgements,1);
  cleanups.forEach(f=>f?.());
});
