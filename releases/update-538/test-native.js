const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const full=fs.readFileSync(process.argv[2],'utf8');
const src=full.slice(full.indexOf('function oe('),full.indexOf('var ie=',full.indexOf('function oe(')));
assert(src.includes('function ve('));
let now=1700000000000, safe=true;
const context={window:{PokerUpdateSafety538:{localSafe:()=>safe}},URL,Promise,Number,Date:{now:()=>now},setTimeout,clearTimeout};
const controller=vm.runInNewContext(src+';ve',context);
const manifest={version:'0.478.71',runtime:'android-13',checksum:'a'.repeat(64),size:100,url:'https://pokerten.com/mobile-updates/android-13/test.zip'};
async function run(kind){
 safe=true;now+=120000;let installs=0,fetches=0,downloads=0,gate,verify=true,resolve;
 const ota={list:async()=>({bundles:[]}),download:async()=>{downloads++;if(kind==='race'){gate=new Promise(r=>resolve=r);await gate;}return{id:'test'}},set:async()=>{installs++}};
 const store={setSafeContext:async()=>{},check:async()=>({status:'current'})};
 const ctrl=controller({ota,store,fetchRelease:async()=>{fetches++;if(kind==='retry'&&fetches===1)throw Error('network');return manifest;},current:{version:'0.478.70',runtime:'android-13'},render:()=>{},verifyEntrance:async()=>verify,verifySeat:async()=>verify});
 if(kind==='active')safe=false;
 if(kind==='denied')verify=false;
 ctrl.start();
 if(kind==='active'){await ctrl.check();assert.equal(fetches,0);assert.equal(installs,0);safe=true;ctrl.contextChanged();await ctrl.check();assert.equal(installs,1);return}
 const promise=ctrl.check();
 if(kind==='race'){while(!resolve)await new Promise(r=>setTimeout(r,0));safe=false;ctrl.setView('poker-table');resolve();}
 await promise;
 if(kind==='retry'){assert.equal(installs,0);now+=61000;ctrl.contextChanged();await ctrl.check();assert.equal(installs,1);}
 else assert.equal(installs,kind==='normal'?1:0);
}
(async()=>{for(const scenario of ['normal','active','denied','race','retry']){await run(scenario);console.log('Native OTA:',scenario,'passed')}})().catch(e=>{console.error(e);process.exit(1)});
