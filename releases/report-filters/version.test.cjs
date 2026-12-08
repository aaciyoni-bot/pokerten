const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const {JSDOM} = require('../../tests/ui/node_modules/jsdom');

const html = readFileSync('index.html', 'utf8');
const release = JSON.parse(readFileSync('assets/release.json', 'utf8'));
const code = readFileSync('assets/js/app-update.js', 'utf8');

test('web entry, recovery page, update feed and worker publish the same release', () => {
    assert.equal(release.version, 456);
    for (const page of [html, readFileSync('update.html', 'utf8')]) {
        assert.match(page, /<meta name="app-version" content="456">/);
        assert.match(page, /assets\/js\/app-update\.js\?v=456"/);
    }
    const worker = readFileSync('sw.js', 'utf8');
    assert.match(worker, /pokerten-shell-v456/);
    assert.match(worker, /type:'POKERTEN_RELEASE',version:456/);
    assert.ok(html.includes("(name === 'pkSettlementReport' || name === 'pkSettlementTerms') ? 125000 : 20000"));
    assert.match(html, /clubculation\.js\?v=report-filters-1/);
});

for (const version of [455, 456]) {
    test('lobby update check in version ' + version, async () => {
        const dom = new JSDOM('<meta name="app-version" content="' + version + '"><body></body>');
        const navigation = [];
        const window = {
            location: {href: 'https://pokerten.com/?v=lobby', replace: url => navigation.push(new URL(url))},
            addEventListener() {}
        };
        try {
            vm.runInNewContext(code, {
                window, document: dom.window.document, navigator: {}, URL, AbortController,
                setTimeout, clearTimeout, setInterval() {},
                fetch: async url => {
                    if (url.startsWith('assets/release.json?')) return {ok: true, json: async () => release};
                    assert.equal(new URL(url).searchParams.get('v'), 'lobby');
                    return {ok: true, text: async () => html};
                }
            });
            const updater = window.PokerAppUpdate;
            assert.equal(updater.version, version);
            updater.setView('lobby');
            const message = await updater.check(true);
            if (version === 455) {
                assert.equal(navigation.length, 1);
                assert.equal(navigation[0].searchParams.get('appVersion'), '456');
            } else {
                assert.equal(navigation.length, 0);
                assert.match(message, /up to date.*456/);
            }
        } finally {
            dom.window.close();
        }
    });
}
