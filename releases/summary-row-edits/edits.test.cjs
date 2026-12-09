const test=require('node:test'), assert=require('node:assert/strict');
const {save,read}=require('./summaryRowEdits');
const fail=(code,msg)=>{throw Object.assign(new Error(msg),{code});};
const manager={manager:true,uid:'boss',role:'owner'};
const agent={manager:false,uid:'A',role:'agent'};
const base={period:{from:1000,to:4000},playerId:'p',agentId:'A',requestId:'req-1',revision:0,edit:{discount:1500,cashBps:8000,tournamentBps:0,excluded:false}};
function fixture(){
 const docs=new Map(); let n=0;
 function ref(path,filter){
  return {path,collection:id=>ref(path+'/'+id),doc:id=>ref(path+'/'+(id||++n)),where:(field,op,value)=>ref(path,[field,value]),
    async snap(){if(path.endsWith('/rows'))return {docs:[...docs.entries()].filter(([k,v])=>k.startsWith(path+'/')&&(!filter||v[filter[0]]===filter[1])).map(([,v])=>({data:()=>v}))};
    return {exists:docs.has(path),data:()=>docs.get(path)};}};
 }
 return {root:ref('club'),tx:{get:r=>r.snap(),set:(r,v)=>docs.set(r.path,v)},docs};
}
test('only management can write; proportional edits, exclusions and resets use one revision per pair and period',async()=>{
 const {root,tx,docs}=fixture();
 const write=(auth,d)=>save(tx,root,auth,{...base,...d},fail,10000);
 await assert.rejects(write(agent,{}),{code:'permission-denied'});
 for(const patch of [{discount:-1},{cashBps:10001},{tournamentBps:0.5}])await assert.rejects(write(manager,{edit:{...base.edit,...patch}}),{code:'invalid-argument'});
 assert.equal((await write(manager,{})).revision,1);
 assert.equal((await write(manager,{})).revision,1);
 await assert.rejects(write(manager,{requestId:'stale',edit:null}),{code:'aborted'});
 await write(manager,{revision:1,requestId:'exclude',edit:{...base.edit,excluded:true}});
 await write(manager,{agentId:'B',requestId:'other'});
 const view={cycle:{id:'cycle_9',startAt:1000},dateRange:{fromAt:1000,toAt:4000}};
 const list=(auth,v=view)=>read(tx,root,auth,v,fail);
 assert.equal((await list(manager)).summaryEdits.rows.length,2);
 const own=(await list(agent)).summaryEdits;assert.equal(own.canEdit,false);assert.deepEqual(own.rows.map(r=>r.agentId),['A']);
 assert.equal((await list({role:'player'})).summaryEdits,undefined);
 assert.equal((await list(manager,{cycle:view.cycle})).summaryEdits.rows.length,0);
 assert.equal((await list(manager,{...view,dateRange:{fromAt:999,toAt:4000}})).summaryEdits.rows.length,0);
 await write(manager,{revision:2,requestId:'reset',edit:null});
 assert.deepEqual((await list(agent)).summaryEdits.rows[0],{agentId:'A',playerId:'p',edit:null,revision:3});
 assert.equal([...docs.keys()].filter(k=>k.startsWith('club/audit/')).length,4);
});

test('edit from a player row, persist on re-entry, remove and restore, reconcile club and agent totals',async()=>{
 const fs=require('node:fs'), {JSDOM}=require('../../tests/ui/node_modules/jsdom'), React=require('../../tests/ui/node_modules/react');
 const dom=new JSDOM('<div id="root"></div>',{url:'https://test.invalid',runScripts:'outside-only'}),w=dom.window;
 Object.assign(global,{window:w,document:w.document,IS_REACT_ACT_ENVIRONMENT:true});
 w.React=React;w.eval(fs.readFileSync('assets/js/clubculation.js','utf8'));
 const root=require('../../tests/ui/node_modules/react-dom/client').createRoot(w.document.getElementById('root'));
 const {Simulate}=require('../../tests/ui/node_modules/react-dom/test-utils');
 const dateRange={fromAt:1000,toAt:4000}, cycle={id:'date_range',startAt:1000,endAt:4000,status:'range'};
 const access=fixture();
 const report={role:'owner',dateRange,cycle,cycles:[],legacy:true,readOnly:true,legacyReport:{players:[{uid:'p',name:'Player One',agentUid:'A',result:-12000,rake:10000}],agents:[{uid:'A',name:'Agent A'}]},
  tournamentSettlement:{percent:30,rows:[{uid:'p',agentId:'A',tournamentNet:-2000,buyIns:2000,share:600}]}};
 const call=async(name,args)=>{
  if(name==='pkSettlementReport')return read(access.tx,access.root,manager,report,fail);
  if(args.action==='list')return {role:'owner',members:[{uid:'A',agentPct:70}]};
  return save(access.tx,access.root,manager,args,fail,10000);
 };
 const mount=key=>React.act(()=>root.render(React.createElement(w.PokerClubculation.Office,{key,user:{uid:'boss',role:'owner'},clubId:'test',initialSummary:true,call})));
 const doc=w.document, btn=s=>[...doc.querySelectorAll('button')].find(b=>b.textContent===s);
 const total=()=>doc.querySelector('.cc-settlement-total > bdi').textContent;
 const click=el=>React.act(()=>el.click());
 const edit=()=>click(doc.querySelector('.cc-row-more'));
 async function input(el,value){await React.act(()=>{el.value=value;Simulate.change(el);});}
 try{
  await mount(1);assert.equal(total(),'−44');await edit();
  const fields=doc.querySelectorAll('dialog input[type=number]');
  await input(fields[0],'80');await input(fields[1],'40');await input(fields[2],'15');
  await click(btn('Save changes'));assert.equal(total(),'−17');
  assert.deepEqual([...doc.querySelector('tfoot tr').cells].map(c=>c.textContent),['Total','−105','88']);
  await input(doc.querySelector('.cc-summary-filter select'),'A');assert.equal(total(),'−17');
  await mount(2);assert.equal(total(),'−17');
  await edit();await click(doc.querySelector('dialog input[type=checkbox]'));await click(btn('Save changes'));
  assert.equal(total(),'0');assert.equal(doc.querySelectorAll('.cc-summary tbody tr').length,0);
  await click(doc.querySelector('.cc-excluded button'));await click(btn('Restore original row'));
  assert.equal(total(),'−44');assert.equal(doc.querySelectorAll('.cc-summary tbody tr').length,1);
 }finally{await React.act(()=>root.unmount());dom.window.close();}
});
