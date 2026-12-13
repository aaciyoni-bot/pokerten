'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const code=readFileSync(join(__dirname,'../accounting-hook.js'),'utf8');
function setup(fx){
  // One instance of the owner hook; running effects on a changed key simulates
  // unmount/switch-club without using the site's Firebase or React dependencies.
  const ref={current:null},global={fb:{auth:{currentUser:{uid:'owner'}},fx}};
  let state,key,cleanup;
  const React={
    createElement:(type,props,...children)=>({type,props,children}),
    useRef:()=>ref,useState:()=>[state,x=>{state=x}],
    useEffect:(effect,[id])=>{if(id!==key){cleanup?.();key=id;cleanup=effect()}}
  };
  const hook=vm.runInNewContext(code+'\ncasinoBooks',{React,global});
  return {hook,global,render:(role='owner',clubId='A')=>hook.use({role},clubId,'owner')};
}
const player=(uid,net)=>{
  const totals={hands:2,stakeCents:500,payoutCents:500+net,netCents:net,houseCents:-net};
  return {uid,name:'Alex',...totals,games:[{game:'novo',...totals}]};
};
const a=player('first',315),b=player('second',-460);
const page=(players,nextCursor=null)=>({clubId:'A',players,nextCursor});
test('owner only, manual read, no duplex request, no late response after club change',async()=>{
  let resolve;const requests=[];
  const {render,hook,global}=setup((name,args)=>{requests.push({name,args});return new Promise(r=>{resolve=r})});
  for(const role of ['agent','player']){
    const viewer=render(role);assert.equal(hook.controls(viewer),null);await viewer.load();
  }
  const owner=render();assert.equal(requests.length,0);assert.equal(owner.owner,true);
  const run=owner.load();await owner.load();
  assert.equal(requests.length,1);assert.equal(requests[0].name,'pkCasinoBetaGate');
  assert.deepEqual({...requests[0].args},{op:'players',clubId:'A',limit:100});
  render('owner','B');resolve(page([a]));await run;
  assert.equal(render('owner','B').book,null);
  global.fb.auth.currentUser=null;
  const stale=render();assert.equal(stale.owner,false);await stale.load();assert.equal(requests.length,1);
});
test('validates club, page, cursor, games, player ID and cross-footed amounts',()=>{
  const {hook:h}=setup();
  const first=h.mergePage(null,page([a],'next'),'A');
  assert.equal(first.complete,false);
  const invalid=[
    page([a]),page([b],'next'),page([],'empty'),page([b,b]),
    page([{...b,houseCents:0}]),page([{...b,netCents:0}]),
    page([{...b,hands:4}]),page([{...b,games:[]}]),
    page([{...b,games:[{...b.games[0],game:'x'}]}]),
    {...page([b]),clubId:'other'}
  ];
  for(const p of invalid)assert.throws(()=>h.mergePage(first,p,'A'));
  const complete=h.mergePage(first,page([b]),'A');
  assert.equal(complete.net,-145);assert.equal(complete.complete,true);
  assert.equal(first.rows.size,1);assert.equal(complete.rows.size,2);
});
test('read-only UID join, Casino-only players, no duplicated net in poker or agent totals',async()=>{
  const requests=[];
  const {hook:h,render}=setup(async(fn,p)=>{requests.push(p);return p.cursor?page([b]):page([a],'more')});
  const sheet={name:'Players',columns:['name','result','rake','id'].map(key=>({key})),
    rows:[['Alex',25,1.5,'first'],['Alex',-25,1,'unrelated']],notes:['','','',''],
    totals:['Total',0,2.5,null]};
  const report={sheets:[sheet,{...sheet,name:'North'},{name:'Agents'}]};
  const original=JSON.stringify(report);
  await render().load();assert.equal(h.enrich(report,render()),report);
  await render().load();assert.equal(requests[1].cursor,'more');
  const owner=render(),result=h.enrich(report,owner);
  const [players,group,agents]=result.sheets;
  assert.equal(JSON.stringify(report),original);assert.equal(agents,report.sheets[2]);
  assert.equal(players.rows.length,3);
  assert.equal(players.rows[0][1],3.15);assert.match(players.rows[0][2],/Novo Poker × 2/);
  assert.equal(players.rows[1][1],null);assert.equal(players.rows[2][1],-4.6);
  assert.equal(players.rows[2][3],null);assert.equal(players.totals[1],-1.45);
  assert.equal(players.totals[3],0);assert.equal(players.totals[4],2.5);
  assert.equal(group.totals[1],null);assert.equal(group.rows.length,2);
  assert.equal(h.extra(owner,[{id:'first'}],true,'').length,1);
  assert.equal(h.extra(owner,[{id:'first'}],true,'agent'),null);
  assert.match(JSON.stringify(h.row(owner,'first',false)),/Novo Poker/);
  assert.equal(h.row(render('agent'),'first',true),null);
  assert.equal(h.enrich(report,render('agent')),report);
});
if(process.argv[2])test('verified build includes both versioned bundles and all report hooks',()=>{
  const source=f=>readFileSync(join(process.argv[2],f),'utf8');
  for(const file of ['clubculation.js','poker-settlement-ui.js']){
    const name='assets/js/'+file,js=source(name);
    assert.ok(source('index.html').includes(name+'?v=463"'));
    assert.equal(js.split(code).length,2);
    for(const fn of ['controls',file==='clubculation.js'?'enrich':'fullWorkbook','row'])assert.ok(js.includes('casinoBooks.'+fn+'('));
    new vm.Script(js);
  }
});
test('full Excel alone adds game ledger; no duplicated credit across agents or collision with agent tab',()=>{
  const {hook:h}=setup(()=>{throw Error()});
  const owner={owner:true,book:h.mergePage(null,page([a,b]),'A')};
  const columns=[{key:'name'},{key:'id'}];
  const sheet={name:'Players',columns,rows:[['Alex','first']],notes:['','','Club: A   |   As of: x','']};
  const report={sheets:[sheet,{...sheet,name:'Casino games'},{...sheet,name:'By agent',
    rows:[['Group','first'],['Alex','first'],['Alex','second'],['Alex','first'],['Subtotal',null]],
    rowKinds:['group','','','','subtotal']}]};
  const book=h.fullWorkbook(report,owner);
  const agent=book.sheets[2],games=book.sheets.at(-1);
  assert.equal(games.name,'Casino games 2');
  assert.equal(games.notes[2],'Club: A');
  assert.equal(games.rows.length,2);
  assert.deepEqual([...games.totals],['Total',null,4,10,8.55,-1.45,1.45,null]);
  assert.deepEqual([...games.rows[0]],['Alex','Novo Poker',2,5,8.15,3.15,-3.15,'first']);
  assert.equal(agent.rows[0][1],null);assert.equal(agent.rows[1][1],null);
  assert.equal(agent.rows[2][1],-4.6);assert.equal(agent.rows[3][1],null);
  assert.equal(agent.rows[4][1],null);
  assert.equal(h.enrich(report,owner).sheets.length,3);
  assert.equal(h.fullWorkbook(report,{...owner,owner:false}),report);
  assert.equal(h.fullWorkbook(report,{owner:true,book:{complete:false}}),report);
});
