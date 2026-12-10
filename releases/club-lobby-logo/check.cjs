'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const site = process.argv[2];
const read = f => fs.readFileSync(path.join(site, f), 'utf8');
const html = read('index.html');
const app = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].find(([,code])=>code.includes('function ClubsView('));
new (require('node:vm').Script)(app[1]);
function slice(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a + 1);
  assert(a >= 0 && b > a, start);
  return html.slice(a,b);
}
assert.equal(JSON.parse(read('assets/release.json')).version,461);
assert(read('sw.js').includes('pokerten-shell-v461'));
assert(read('sw.js').includes("type:'POKERTEN_RELEASE',version:461"));
for (const page of [html,read('update.html')]) assert(page.includes('app-version" content="461"'));
const styles = [...html.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>|<link rel="stylesheet" href="(assets\/css\/[\w.-]+)\?[^"]+">/gi)]
  .map(([tag,f])=>f ? (fs.existsSync(path.join(site,f))?'<style>'+read(f)+'</style>':'') : tag).join('\n');
const reactFile = name => path.join(path.dirname(require.resolve(name+'/package.json')), 'umd', name+'.production.min.js');

// Use the shipped views and CSS offline. No account, server, or real table.
const fixture = `
const {useState,useRef,useEffect}=React, h=React.createElement;
const CLUB_ID='a', user={uid:'test',username:'Tester'}, clubSettings={}, DEFAULT_RAKE_PCT=5, manualBuyInThreshold=300;
const useDesktopPokerTable=()=>innerWidth>=900, useInstalledAppDisplay=()=>false;
const canManageGame=()=>true, isGodUser=()=>false, canOpenBackoffice=()=>false, unionClubContext=()=>({});
const formatMoney=String, formatShort=String, buyInMin=s=>+s.minBuyIn, buyInMax=s=>+s.maxBuyIn, round2=n=>Math.round(n*100)/100;
const AppReleaseControls=()=>null, PokerWaitlistIndicator=()=>null, BlueTableActions=()=>null;
window.PokerAuthUI={PlayerId:()=>null};
const logo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="#192c50"/><text text-anchor="middle" x="120" y="83" font-size="42" font-weight="bold" fill="white">LOGO</text></svg>');
const squareLogo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="black"/><text x="120" y="134" text-anchor="middle" font-size="40" font-weight="bold" fill="white">SAMPLE</text></svg>');
const avatarUrl=()=>logo, badge={id:'pool',role:'master'}, club={id:'a',ownerUid:'test',name:'Sample Club',logo,unionBadge:badge};
const tables = [false,true].map(dc=>({docId:dc?'open-dc':'open-nlh',type:'poker',clubId:'a',
  settings:{baseGameType:'NLH',isDealerChoice:dc,tableName:'NLH',blinds:1,minBuyIn:50,maxBuyIn:200,maxPlayers:6},
  gameState:{phase:'flop',currentGameType:'NLH'},players:{p:{},q:{}}}));
const calls=[];
const pokerCommand=async (name,args)=>{
  if(name==='pkUnionView')return {cards:{a:{...badge,playingNow:13,openTables:12,totalPlayers:84}}};
  if(name==='pkUnionPlay' && args.op==='lobby')return {tables,nextCursor:null};
  if(name==='pkTableCreate'){calls.push(args.settings);return {};}
  throw Error('Unexpected command');
};
${slice('const clubCode = id =>','function ProfileView(')}
${slice('const VARIANT_STYLE =','const computeAgentCuts =')}
${slice('const GAME_CARDS =','const HOLE_ORD =')}
${slice('function defaultBotEntry(','function AdditionalTableLobby(')}
${slice('const Field = ({','function TableSettingsEditor(')}
${slice('function PokerCreateView(','function PokerFullscreenButton(')}
${slice('function ReferenceLobbyHeader(','function CardTableSetup(')}
function LobbyFixture({pokFilter}){
  const pokerTables=tables, runningOnly=false, hideFull=false, tableSort='default', fillingTables={}, deletingTables={};
  const onJoinPoker=t=>window.opened=t.docId, setPokFilter=showLobby;
  ${slice('  const displayTableName = (s,game)', '  const durakTables = tables.filter')}
  return h('section',{className:'club-lobby'},
    h(ReferenceLobbyHeader,{club,user,tables}),
    h('div',{className:'blue-variant-tabs'},${slice('ALL_POKER_VARIANTS.map(v => {',"), React.createElement('div',{className:'reference-lobby-filters'")}),
    h('div',{className:'desktop-table-grid'},${slice('shownPoker.map((t,index) => {',', shownPoker.length === 0')}),
    h(PokerUnionTables.Tables,{club:{id:'member',unionBadge:{...badge,role:'member'}},user,tables:[],call:pokerCommand,
      tableGame:pokerLobbyGame,variant:pokFilter,buyInMin,buyInMax,money:formatMoney}));
}
const root=ReactDOM.createRoot(document.getElementById('app'));
function showPicker(src=logo,union=true) {
  document.documentElement.classList.toggle('pt-desktop',useDesktopPokerTable());
  root.render(h(ClubsView,{user,clubs:[{...club,logo:src,unionBadge:union?badge:null},{id:'b',name:'Plain'},{id:'c',public:true,name:'Search Club',logo}],
    myMems:['a','b'].map(clubId=>({clubId,status:'approved'})),onEnter:c=>window.entered=c.id}));
}
function showLobby(pokFilter='all'){root.render(h(LobbyFixture,{pokFilter}));}
function showCreate(){root.render(h('div',{className:'club-surface'},h(PokerCreateView,{user,clubSettings,onCreated:()=>{}}),h(QuickBotTableCreate,{user,clubSettings})));}
showPicker();
`;
new Function(fixture);

async function check(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin==='https://test.invalid' && url.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><html><head><style>*{box-sizing:border-box}body{margin:0;background:#071426}.flex{display:flex}.flex-col{flex-direction:column}.items-center{align-items:center}.sr-only{position:absolute;clip-path:inset(50%)}.w-full{width:100%}</style>${styles}</head><body class="poker-theme"><div id="root"><div class="pt-theme" id="app"></div></div></body></html>`});
    if(url.href==='https://test.invalid/assets/brand/club-glass-v333.webp?v=461')return r.fulfill({path:path.join(site,'assets/brand/club-glass-v333.webp')});
    return r.abort();
  });
  await page.goto('https://test.invalid/');
  for(const name of ['react','react-dom'])await page.addScriptTag({path:reactFile(name)});
  for(const name of ['poker-unions','poker-union-tables'])await page.addScriptTag({content:read('assets/js/'+name+'.js')});
  await page.addScriptTag({content:fixture});
  const card=page.getByRole('button',{name:'Enter Sample Club',exact:true});
  const logo=card.locator('img[data-club-logo]');
  await logo.waitFor();
  await card.getByText('84',{exact:true}).waitFor();
  const box=await logo.boundingBox();
  assert(box.width>=100 && box.height>=100,JSON.stringify(box));
  assert.equal(await logo.evaluate(el=>getComputedStyle(el).objectFit),'contain');
  assert.doesNotMatch(await card.innerText(),/Sample Club/);
  assert.match(await card.innerText(),/ID \d{6}/);
  assert(await card.locator('.pu-badge').isVisible());
  if(process.env.CHECK_SHOTS)await card.screenshot({path:path.join(process.env.CHECK_SHOTS,width+'.png')});
  if(width<900){
    const frame=card.locator(':scope > img.blue-orb-skin');
    assert.equal(await logo.evaluate(el=>getComputedStyle(el).clipPath),'none');
    await frame.evaluate(img=>img.decode());
    await card.locator('img[data-glass-ready]').waitFor();
    assert(await frame.evaluate(el=>el.naturalWidth>0 && getComputedStyle(el).opacity==='1' && getComputedStyle(el).pointerEvents==='none'));
    const rim=await frame.boundingBox(), bounds=await card.boundingBox();
    for(const key of ['x','y','width','height'])assert(Math.abs(rim[key]-bounds[key])<1);
    assert(Math.abs(rim.width-rim.height)<1);
    await page.evaluate(()=>showPicker(squareLogo));
    await card.locator('img[data-square-logo]').waitFor();
    assert.match(await logo.evaluate(el=>getComputedStyle(el).clipPath),/^circle/);
    assert.doesNotMatch(await card.innerText(),/Sample Club/);
    assert((await logo.boundingBox()).height>=100);
    assert.equal(await card.evaluate(el=>getComputedStyle(el,'::before').content),'none');
    if(process.env.CHECK_SHOTS)await card.screenshot({path:path.join(process.env.CHECK_SHOTS,width+'-square.png')});
    await frame.evaluate(el=>{el.src='data:image/png;base64,AAAA';});
    await card.locator('img[data-glass-ready]').waitFor({state:'detached'});
    assert(await card.evaluate(el=>{
      const css=getComputedStyle(el,'::before');
      return css.content!=='none' && css.borderRadius==='50%' && parseFloat(css.borderWidth)>0 && css.pointerEvents==='none';
    }));
    if(process.env.CHECK_SHOTS)await card.screenshot({path:path.join(process.env.CHECK_SHOTS,width+'-fallback.png')});
  }
  const discovery=page.locator('.pu-directory-grid button');
  await discovery.locator('img[data-club-logo]').waitFor();
  assert.doesNotMatch(await discovery.innerText(),/Search Club/);
  await page.locator('#clubCodeIn').fill(await page.evaluate(()=>clubCode('c')));
  await page.locator('.club-card img[data-club-logo]').waitFor();
  assert.doesNotMatch(await page.locator('.club-card').innerText(),/Search Club/);
  for(const src of ['data:image/png;base64,AAAA',null]){
    await page.evaluate(value=>showPicker(value),src);
    await card.getByText('Sample Club',{exact:true}).waitFor();
  }
  await page.evaluate(()=>showPicker());
  await logo.waitFor();
  await card.press('Enter');
  assert.equal(await page.evaluate(()=>window.entered),'a');
  await page.evaluate(()=>showLobby());
  await page.locator('.reference-club-name h1').filter({hasText:'Sample Club'}).waitFor();
  const dc=page.getByRole('button',{name:'DC tables'});
  await page.locator('.pu-row[data-lobby-game="Dealer Choice"]').waitFor();
  assert.equal(await page.locator('.tbl-row').count(),2);
  assert.equal(await page.locator('.desktop-table-grid .dc-lobby-heading').count(),1);
  await page.getByRole('button',{name:'NLH tables'}).click();
  await page.locator('.club-lobby .dc-lobby-heading').first().waitFor({state:'hidden'});
  assert.equal(await page.locator('.tbl-row, .pu-row').count(),2);
  await dc.click();
  await page.locator('.tbl-row[data-lobby-game="Dealer Choice"]').waitFor();
  assert.equal(await page.locator('.tbl-row, .pu-row').count(),2);
  assert.equal(await dc.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(45, 212, 191)');
  assert.equal(await page.locator('.tbl-row .tbl-stakes').evaluate(el=>getComputedStyle(el).color),'rgb(94, 234, 212)');
  const row=page.locator('.tbl-row');
  assert.match(await row.innerText(),/DC 1\/2/);
  assert.doesNotMatch(await row.innerText(),/NLH/);
  if(process.env.CHECK_SHOTS)await page.locator('.desktop-table-grid').screenshot({path:path.join(process.env.CHECK_SHOTS,width+'-dc.png')});
  await row.press('Enter');
  assert.equal(await page.evaluate(()=>window.opened),'open-dc');
  await page.evaluate(()=>showCreate());
  const selector=page.locator('select[aria-label="Game type"]');
  await selector.selectOption('Dealer Choice');
  const open=page.getByRole('button',{name:'Open table',exact:true});
  await open.click();
  await selector.selectOption('Omaha 5');
  await open.click();
  await page.getByRole('button',{name:'Open table with bots'}).click();
  await page.getByLabel('Quick table game').selectOption('Dealer Choice');
  await page.getByRole('button',{name:'Create bot table'}).click();
  assert.deepEqual(await page.evaluate(()=>calls.map(s=>[s.baseGameType,s.isDealerChoice])),
    [['NLH',true],['Omaha 5',false],['NLH',true]]);
  assert.deepEqual(errors,[]);
  console.log(width,'logo:',box.width,'px, frame, fallback, search, DC, union filters, creation OK');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium'});
  try{for(const [w,h] of [[390,844],[320,640],[768,1024],[1366,768]])await check(browser,w,h);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
