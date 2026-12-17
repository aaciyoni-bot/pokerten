'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const file=path.resolve(__dirname,'lookup/index.js');
const sdk=Module.createRequire(file);
const firebase=sdk('firebase-functions/v2/https');
const {pkFindClubByCode: deployed}=require(file);
assert.equal(deployed.__endpoint.region[0],'us-central1');
const source=fs.readFileSync(file,'utf8');
const docs=new Map([['club_123456789abc',false],['main',false],['ghost',true],['Aa',false],['BB',false]]);
let scans=0, reads=0;
function doc(id) { return {id, exists:docs.has(id),get:key=>{assert.equal(key,'archived');return docs.get(id)}}; }
const db={
  collection:name=>{
    assert.equal(name,'clubs');
    return {select:(...fields)=>{
      assert.deepEqual(fields,['archived']);
      return {get:async()=>{scans++;return {docs:[...docs.keys()].map(doc)}}};
    }, doc};
  },
  getAll:async(ref,opts)=>{reads++;assert.deepEqual(opts,{fieldMask:['archived']});return [ref];}
};
const mock={
  'firebase-admin/app':{initializeApp:()=>{}},
  'firebase-admin/firestore':{getFirestore:()=>db},
  'firebase-functions/v2/https':{...firebase,onCall:(_options,handler)=>handler}
};
const api={};
Function('require','exports',source)(name=>mock[name],api);
const client=fs.readFileSync(process.argv[2]+'/index.html','utf8');
const code=Function(client.slice(client.indexOf('const clubCode = id =>'),client.indexOf('const ClubRotaryCarousel'))+';return clubCode;')();
const lookup=(data,uid='test')=>api.pkFindClubByCode({data,auth:uid&&{uid}});
(async()=>{
  await assert.rejects(lookup({code:'123456'},null),{code:'unauthenticated'});
  for(const data of [null,{}, {code:'1'}, {code:123456},{code:'1234567'},{code:'123456',list:true},{code:'1abcde'}])
    await assert.rejects(lookup(data),{code:'invalid-argument'});
  assert.equal(scans,0);
  const id='club_123456789abc';
  await Promise.all([id,'main'].map(async name=>assert.deepEqual(await lookup({code:code(name)}),{clubId:name})));
  for(const name of ['ghost','unlisted','Aa','BB'])assert.deepEqual(await lookup({code:code(name)}),{clubId:null});
  assert.equal(scans,1);assert.equal(reads,2);
  docs.set(id,true);
  assert.deepEqual(await lookup({code:code(id)}),{clubId:null});
  docs.delete('main');
  assert.deepEqual(await lookup({code:code('main')}),{clubId:null});
  for(let i=0;i<12;i++)await lookup({code:'000000'},'other');
  await assert.rejects(lookup({code:'000000'},'other'),{code:'resource-exhausted'});
  console.log('Exact-code lookup matches client, rejects unauthenticated or malformed requests and ambiguous, archived or deleted matches.');
})().catch(e=>{console.error(e);process.exitCode=1});
