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
  assert.ok(html.includes("function pinPokerHeroFan("));
  assert.ok(html.includes("function clearPokerHeroLane("));
  assert.match(html, /New display name \(up to 16 characters\)/);
  assert.ok(html.includes('assets/css/poker-player-name.css?v='));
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
  assert.ok(html.includes('data-clubculation-entry'));
  assert.ok(html.includes('poker-seat-availability'));
  assert.ok(html.includes('function fitPokerHand('));
  assert.ok(html.includes('duration:flightMs, easing:\'linear\''));
  assert.ok(html.includes('showdownHand(liveSeat, liveGame, srvEngine)'));
  assert.ok(html.includes("}, gs.dealerUid === p.uid && React.createElement('span', {className:'poker-dealer-marker'"));
  const seatStyles = await readFile(new URL('../www/assets/css/poker-mobile-seats.css', import.meta.url), 'utf8');
  assert.match(seatStyles, /\.poker-seat-plaque > \.player-pod\s*\{[^}]*overflow: visible/, 'Show the entire dealer disc over the rounded avatar');
  assert.match(seatStyles, /\[data-iphone\][^{}]+\[data-seat-row="upper"\] \.poker-seat-plaque\s*\{\s*--plaque-lift: 0px !important/);
  assert.ok(html.includes('assets/css/poker-mobile-seats.css?v='+release.version));
  assert.deepEqual(await readFile(new URL('../www/assets/css/poker-mobile-seats.css', import.meta.url)),
    await readFile(new URL('../../assets/css/poker-mobile-seats.css', import.meta.url)));
  const office = await readFile(new URL('../www/assets/js/clubculation.js', import.meta.url), 'utf8');
  assert.ok(office.includes('PokerClubculation') && office.includes('Print report'));
  const accountScript = html.indexOf('assets/js/poker-settlement-ui.js');
  const reportScript = html.indexOf('assets/js/clubculation.js?v=' + release.version);
  assert.ok(accountScript >= 0 && reportScript > accountScript, 'Install the member-facing statement exporter after account setup');
  assert.ok(office.includes('global.PokerSettlementExcel={'));
  assert.ok(html.includes("alt:''}),currentView!=='clubculation' && "));
  assert.doesNotMatch(office, /\bbots?\b|\bgod[ _-]*mode\b|rummi[ck]ube?/i);
  const wordmark = 'assets/brand/pokerten-launch-wordmark.png';
  assert.ok(html.includes(wordmark) && html.includes('BY Orizis Technology'));
  assert.doesNotMatch(html, /pokerten-orizis-intro\.mp4|pokerten-desktop-394\.mp4|className:'blue-launch-icon'/);
  assert.deepEqual(await readFile(new URL('../www/' + wordmark, import.meta.url)),
    await readFile(new URL('../../' + wordmark, import.meta.url)));
  assert.match(html, /href="assets\/css\/poker-iphone\.css\?v=7"/);
  assert.match(html, /href="assets\/css\/poker-table-finish\.css\?v=5"/);
  assert.equal(await readFile(new URL('../www/assets/css/poker-table-finish.css', import.meta.url), 'utf8'),
    await readFile(new URL('../../assets/css/poker-table-finish.css', import.meta.url), 'utf8'));
  assert.equal(await readFile(new URL('../www/assets/css/poker-iphone.css', import.meta.url), 'utf8'),
    await readFile(new URL('../../assets/css/poker-iphone.css', import.meta.url), 'utf8'));
  const deck = 'assets/design/poker-deck-ivory.webp';
  assert.deepEqual(await readFile(new URL('../www/' + deck, import.meta.url)),
    await readFile(new URL('../../' + deck, import.meta.url)));
  const updater = await readFile(new URL('../www/assets/js/native-update.js', import.meta.url), 'utf8');
  assert.doesNotMatch(updater, /serviceWorker|fetch\(|location\.replace/);
  assert.match(updater, /play\.google\.com\/store\/apps\/details\?id=com\.orizis\.pokerten/);
  const files = await readdir(new URL('../www/', import.meta.url));
  assert.deepEqual(files.sort(), ['account-deletion.html', 'assets', 'index.html', 'manifest.json', 'privacy.html', 'vendor']);
  assert.match(html, /href:"account-deletion.html"/);
  const deletion = await readFile(new URL('../www/account-deletion.html', import.meta.url), 'utf8');
  const originalDeletion = await readFile(new URL('../account-deletion.html', import.meta.url), 'utf8');
  const contact = originalDeletion.match(/mailto:[^"'\s>]+/);
  assert.ok(contact && deletion.includes(contact[0]));
  assert.match(deletion, /Nothing is submitted until you send the email/);
  assert.equal(await readFile(new URL('../../index.html', import.meta.url), 'utf8'), source);
});
