import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../client/api.js',import.meta.url),'utf8')
 .replace(/^import .*;$/gm,'').replace(/^export /gm,'')+'\n({currentUser,call,clubId})';
const authError={code:'functions/unauthenticated'};
function boot(){
 const auth={currentUser:null},calls=[],redirects=[],body={hidden:false};
 const roots=['casino-lobby','shared-app','shared-toast'].map(id=>({id,text:'private',replaceChildren(){this.text=''}}));
 let callback;
 const api=vm.runInNewContext(source,{
  URL,initializeApp:()=>({}),getAuth:()=>auth,getFunctions:()=>({}),
  onAuthStateChanged:(a,fn)=>{assert.equal(a,auth);callback=fn;return ()=>{callback=null}},
  httpsCallable:(fx,name,options)=>data=>new Promise((resolve,reject)=>{
   calls.push({name,options,data,uid:auth.currentUser.uid,resolve,reject})
  }),
  document:{body,querySelectorAll:selector=>roots.filter(r=>selector.includes('#'+r.id))},
  location:{href:'https://example.test/casino/?club=source',replace:path=>redirects.push(path)}
 });
 function set(uid,notify=true){auth.currentUser=uid?{uid}:null;if(notify)callback(auth.currentUser)}
 function cleared(){
  assert.equal(body.hidden,true);
  assert.ok(roots.every(r=>!r.text));
  assert.deepEqual(redirects,['../']);
 }
 return {...api,calls,redirects,set,cleared};
}
test('initial authentication waits, anonymous stays signed out, same UID retains the session',async()=>{
 const guest=boot();guest.set(null);
 assert.equal(await guest.currentUser(),null);
 await assert.rejects(guest.call('pkCasinoBetaGame',{}),authError);
 assert.deepEqual(guest.redirects,[]);assert.equal(guest.calls.length,0);
 const page=boot(),first=page.currentUser();
 await assert.rejects(page.call('pkCasinoBetaGate',{}),authError);
 page.set('owner');assert.equal((await first).uid,'owner');
 const reply=page.call('pkCasinoBetaGate',{clubId:page.clubId,op:'status'});
 assert.equal(page.calls[0].data.clubId,'source');assert.equal(page.calls[0].options.timeout,20000);
 page.set('owner');page.calls[0].resolve({data:'ok'});
 assert.equal(await reply,'ok');assert.deepEqual(page.redirects,[]);
 const failure=page.call('pkCasinoBetaGate',{});page.calls[1].reject(Error('offline'));
 await assert.rejects(failure,/offline/);
});
test('sign-out and rapid account changes clear content and invalidate all outstanding requests',async()=>{
 for(const next of [null,'other']){
  const page=boot();page.set('owner');await page.currentUser();
  const summary=page.call('pkCasinoBetaGate',{op:'summary'});
  const poll=page.call('pkCasinoBetaGame',{op:'poll'});
  page.set(next);page.cleared();page.set('owner');
  page.calls[0].resolve({data:'old report'});page.calls[1].reject(Error('old response'));
  await Promise.all([assert.rejects(summary,authError),assert.rejects(poll,authError)]);
  assert.equal(await page.currentUser(),null);
  await assert.rejects(page.call('pkCasinoBetaGame',{op:'join'}),authError);
  page.cleared();assert.equal(page.calls.length,2);
 }
});
test('identity is checked before dispatch and after response even before observer notification',async()=>{
 for(const pending of [false,true]){
  const page=boot();page.set('owner');await page.currentUser();
  const load=()=>page.call('pkCasinoBetaGate',{op:'players'});
  const reply=pending?load():null;
  page.set('other',false);
  if(pending)page.calls[0].resolve({data:'private'});
  await assert.rejects(reply||load(),authError);page.cleared();
  assert.equal(page.calls.length,pending?1:0);
 }
});
