'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

module.exports = async function checkFooter(index, room) {
  const root = path.resolve(__dirname, '../..');
  const styles = index.match(/<style\b[^>]*>[\s\S]*?<\/style>|<link\b[^>]*href="assets\/css\/[^"]+"[^>]*>/gi).join('\n');
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files']
  });
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'iphone-footer-'));
  try {
    const file = path.join(dir, 'table.html');
    fs.writeFileSync(file, `<meta charset="utf-8"><base href="${pathToFileURL(root + '/')}">
      ${styles}
      <style>*{box-sizing:border-box}body{margin:0}.relative{position:relative}.absolute{position:absolute}
      .h-full{height:100%}.w-full{width:100%}.flex{display:flex}.flex-col{flex-direction:column}
      .items-center{align-items:center}.flex-1{flex:1}.shrink-0{flex-shrink:0}.w-9,.h-9{min-width:36px}
      .grid{display:grid}.grid-cols-3{grid-template-columns:repeat(3,1fr)}
      #root{height:100dvh;padding:0 0 var(--test-home,0px)}.poker-action-recap{display:block}</style>
      <div id="root">${room}</div>`);
    const page = await browser.newPage();
    await page.goto(pathToFileURL(file).href);
    for (const [width,height,home] of [[320,568,0],[390,645,34],[393,852,34]]) {
      await page.setViewportSize({width,height});
      const result = await page.evaluate(home => {
        document.documentElement.style.setProperty('--test-home', home + 'px');
        const table = document.querySelector('.poker-room');
        table.dataset.iphone = 'true';
        const buttons = table.querySelector('.poker-action-buttons');
        const status = table.querySelector('.poker-action-meta [role="status"]');
        status.innerHTML = '<span class="poker-action-recap">AZAM · CALL 226.3 · ALL-IN</span>Waiting for another player';
        const seat = table.querySelector('.poker-seat-hero .poker-player-info');
        function bounds() {
          const message = status.getBoundingClientRect();
          const player = seat.getBoundingClientRect();
          return {
            gap: message.top - player.bottom,
            bottom: message.bottom, roomBottom: table.getBoundingClientRect().bottom,
            inside: message.bottom <= table.getBoundingClientRect().bottom && message.top >= 0,
            inFlow: getComputedStyle(status).position === 'static'
          };
        }
        const withActions = bounds();
        const next = buttons.nextSibling, dock = buttons.parentNode;
        buttons.remove();
        const waiting = bounds();
        status.classList.add('poker-showdown-summary');
        status.innerHTML += '<span><strong>' + Array(7).fill('Long winner name +276.60').join(' · ') + '</strong><small>Showdown</small></span>';
        const awards = bounds();
        status.scrollTop = status.scrollHeight;
        const allAwardsReachable = status.scrollHeight > status.clientHeight && status.scrollTop > 0;
        status.classList.remove('poker-showdown-summary');
        delete table.dataset.iphone;
        status.textContent = 'Waiting for another player';
        const checkFold = document.createElement('button');
        checkFold.textContent = 'CHECK / FOLD';
        status.parentElement.appendChild(checkFold);
        const standard = bounds();
        const textBox = status.getBoundingClientRect();
        const chatBox = status.previousElementSibling.getBoundingClientRect();
        const checkBox = checkFold.getBoundingClientRect();
        const betweenControls = textBox.left >= chatBox.right && textBox.right <= checkBox.left;
        checkFold.remove();
        dock.insertBefore(buttons, next);
        return {withActions,waiting,awards,allAwardsReachable,standard,betweenControls};
      },home);
      for (const state of ['withActions','waiting','awards','standard']) {
        const sample=result[state];
        assert.ok(sample.gap >= 0 && sample.inside && sample.inFlow, JSON.stringify({width,height,state,sample}));
      }
      assert.ok(result.allAwardsReachable, 'long split-pot results scroll within the footer');
      assert.ok(result.betweenControls, 'portrait waiting text fits between chat and Check / Fold');
    }
  } finally {
    await browser.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
};
