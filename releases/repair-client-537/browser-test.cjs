// Actual browser DOM interactions with exact staged UI; fake accounts/rooms only.
// The localhost fixture deliberately has no Firebase SDK, credentials or network.
const fs=require('fs'), path=require('path'), assert=require('assert/strict'), http=require('http');
const {chromium,webkit,devices}=require('playwright');
const [web,native,clubWeb,clubNative]=process.argv.slice(2);
function roster(file){const s=fs.readFileSync(file,'utf8');const a=s.indexOf('function useWorldRoster537('),b=s.indexOf('function WorldClubFelt({',a);assert(a>=0&&b>a);return s.slice(a,b)}
const react=fs.readFileSync(path.join(path.dirname(require.resolve('react/package.json')),'umd/react.production.min.js'),'utf8');
const dom=fs.readFileSync(path.join(path.dirname(require.resolve('react-dom/package.json')),'umd/react-dom.production.min.js'),'utf8');
const script=(s)=>'<script>'+s.replace(/<\/script/gi,'<\\/script')+'</script>';
const mock=`
const h=React.createElement, CLUB_ID='sandbox-club';
const avatarUrl=()=> 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const gameName519=x=>x, isHebrew519=()=>false, ptL518={useLanguage:()=> 'en',t:x=>x};
window.testOwner=true;
const isGodUser=()=>window.testOwner,canManageGame=()=>window.testOwner;
window.fb={auth:{currentUser:{uid:'sandbox-owner'}},viewerGrant:{generation:1,email:'owner@example.invalid',expiresAt:Date.now()+600000}};
window.calls=[];window.roster={ok:true,rosterVersion:1,version:'h1',pauseRevision:'p1',canSeat:true,available:[{alias:'Shahar',avatarSeed:'av3d::butterfly'},{alias:'Maya'}],seats:[{index:2,alias:'Evan',paused:false,queued:false,renameAllowed:true}]};
let rev=1;
window.fb.fx=async(name,req)=>{
 if(!window.testOwner)throw Error('permission-denied');
 if(name!=='pkWorld'||req.pool!=='NLH-5'||req.roomId!=='NLH-5-1')throw Error('unknown room');
 window.calls.push(req);
 if(req.action==='list')return structuredClone(window.roster);
 if(req.version!==window.roster.version||req.pauseRevision!==window.roster.pauseRevision)throw Error('stale');
 const seat=window.roster.seats.find(p=>p.index===req.seatIndex);
 if(req.action==='seat'){if(!window.roster.available.find(x=>x.alias===req.name))throw Error('duplicate');window.roster.available=window.roster.available.filter(p=>p.alias!==req.name);window.roster.seats.push({index:3,alias:req.name,paused:false,queued:false,renameAllowed:true})}
 else if(req.action==='pause'&&seat){seat.paused=req.enabled}
 else if(req.action==='rename'&&seat){seat.alias=req.name;window.roster.available=window.roster.available.filter(x=>x.alias!==req.name)}
 else throw Error('invalid action');
 window.roster.pauseRevision='p'+(++rev);return {ok:true};
};
function TournamentDialog({children,title,onClose,className}){return h('div',{className:'pt-tour-dialog '+className,role:'dialog','aria-label':title,style:{position:'fixed',inset:'8px 0 auto',margin:'auto',maxWidth:'calc(100vw - 16px)',boxSizing:'border-box',zIndex:80}},h('button',{onClick:onClose,'aria-label':'Close'},'×'),children)}
async function pokerCommand(name,req){
 if(!window.testOwner||name!=='pkTableManage'||req.clubId!==CLUB_ID)throw Error('permission-denied');
 window.calls.push(req);
 if(req.action==='probe')return {ok:true,version:1};
 return {ok:true,version:1,game:req.game,revision:1,firstNames:['Ari'],lastNames:['Levi'],nicknames:['Shahar','Evan'],favorites:[{name:'Shahar',avatarSeed:'av3d::butterfly'}],maxFavorites:12};
}
`;
const root=`
function App(){
 const [selected,setSelected]=React.useState([]),[busy,setBusy]=React.useState(false),[folds,setFolds]=React.useState(0);
 const r=useWorldRoster537({uid:'sandbox-owner',profile:{},pool:'NLH-5',roomId:'NLH-5-1',enabled:true,busy});
 return h('main',{id:'room'},h('header',{id:'top'},h('strong',null,'WORLD'),r.toggle),
 r.panel,h('div',{className:'felt'},h('div',{className:'opponent'},'Evan'),h('div',{className:'community'},'A♠  9♦  3♣'),h('div',{className:'own'},'K♥ K♣')),
 h('div',{className:'dock'},h('button',{onClick:()=>setFolds(n=>n+1)},'Fold'),h('output',{id:'folds'},folds),h('button',{onClick:()=>setBusy(v=>!v)},'Toggle Busy')),
 h('section',{id:'clubs'},h(CharacterPicker522,{user:{uid:'sandbox-owner'},clubId:CLUB_ID,game:'NLH',count:1,selected,onSelect:setSelected,disabled:false}),h('output',{id:'chosen'},selected.join(','))));
}
ReactDOM.createRoot(document.getElementById('root')).render(h(App));
`;
const html=(label)=>'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;color:#fff;background:#071524;font:16px system-ui}button,select{font:inherit}#room{position:relative;max-width:740px;margin:auto;min-height:100dvh}#top{display:flex;height:60px;align-items:center;justify-content:space-between;padding:6px 12px;gap:8px;background:#11283c}.felt{height:45dvh;border:2px solid #40979a;margin:10px;border-radius:35%;display:flex;align-items:center;justify-content:space-around;flex-direction:column;background:#0a3b43}.dock{display:flex;align-items:center;justify-content:space-around;min-height:56px}#clubs{padding:12px}button{min-height:44px}#chosen{display:block}.ww-menu button{white-space:normal}</style></head><body><div id="root"></div>'+script(react)+script(dom)+script(mock)+script(roster(label==='native'?native:web))+script(fs.readFileSync(label==='native'?clubNative:clubWeb,'utf8'))+script(root)+'</body></html>';
const server=http.createServer((req,res)=>{const p=req.url==='/native'?'native':'web';res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html(p))});
const profiles=[['iPhone WebKit',webkit,devices['iPhone 14'],'web'],['Android Chromium',chromium,devices['Pixel 7'],'native'],['Desktop Chromium',chromium,{viewport:{width:1440,height:900}},'web']];
async function button(page,name,touch){const b=page.getByRole('button',{name,exact:true});await b.waitFor({state:'visible'});const box=await b.boundingBox();assert(box&&box.height>=42,`${name} too small`);await (touch?b.tap():b.click())}
async function run(label,browserType,options,kind){
 const b=await browserType.launch({headless:true});const ctx=await b.newContext(options);
 await ctx.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));let touch=options.hasTouch===true;
 try{
 await p.goto('http://127.0.0.1:'+server.address().port+'/'+kind);
 await button(p,'Bots',touch);await p.getByRole('region',{name:'Manage bots'}).waitFor();
 const panel=p.getByRole('region',{name:'Manage bots'});const box=await panel.boundingBox(),vp=p.viewportSize();assert(box.x>=0&&box.x+box.width<=vp.width+1&&box.y>=0&&box.y+box.height<=vp.height+1,'roster outside viewport');
 await p.getByRole('combobox',{name:'Choose bot'}).selectOption('Shahar');
 await button(p,'Seat selected bot',touch);await p.waitForFunction(()=>window.roster.seats.some(p=>p.alias==='Shahar'));
 const evan=panel.locator('div').filter({has:p.getByText('Evan',{exact:true})}).filter({has:p.getByRole('button',{name:'Sit Out',exact:true})});
 await evan.last().getByRole('button',{name:'Sit Out',exact:true}).tap({force:false}).catch(async()=>evan.last().getByRole('button',{name:'Sit Out',exact:true}).click());
 await p.waitForFunction(()=>window.roster.seats[0].paused);
 await button(p,'Back In',touch);await p.waitForFunction(()=>!window.roster.seats[0].paused);
 await p.getByRole('combobox',{name:'Choose bot'}).selectOption('Maya');
 const rename=panel.getByRole('button',{name:'Rename',exact:true}).first();await (touch?rename.tap():rename.click());
 await p.waitForFunction(()=>window.roster.seats[0].alias==='Maya');
 await button(p,'Close',touch);await button(p,'Fold',touch);await p.waitForFunction(()=>document.querySelector('#folds').textContent==='1');
 await button(p,'Choose characters',touch);await p.getByRole('searchbox',{name:'Search characters'}).fill('Shahar');
 await button(p,'Select Shahar',touch);await button(p,'Use selection',touch);await p.waitForFunction(()=>document.querySelector('#chosen').textContent==='Shahar');
 // Revocation removes both access controls, not just the overlay.
 await p.evaluate(()=>{window.testOwner=false;window.fb.auth.currentUser={uid:'sandbox-viewer'};window.dispatchEvent(new Event('pokerten-access-changed'))});
 await p.getByRole('button',{name:'Bots',exact:true}).waitFor({state:'hidden'});await p.getByRole('button',{name:'Choose characters',exact:true}).waitFor({state:'hidden'});
 assert.equal(errs.length,0,errs.join('; '));
 console.log(label+' PASS: actual browser touch/click, roster layout, choose/seat, pause/resume/rename, club picker, access revoked, no external requests');
 }finally{await b.close()}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const args of profiles)await run(...args)}finally{server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
