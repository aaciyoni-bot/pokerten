'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {backfill}=require('../cardGameViewBackfill');

function fixture(tables,rows) {
  const db={};
  const collections={tables,tableLobbyViews:rows};
  db.collection=name=>{
    const docs=collections[name];assert.ok(docs);
    let cursor,limit;
    return {
      where(field,op,games){assert.equal(field,'type');assert.equal(op,'in');assert.deepEqual(games,['durak','ofc']);return this;},
      orderBy(field){assert.equal(field,'__name__');return this;},
      select(...fields){assert.equal(fields.length,0,'the scanner never reads game payloads');return this;},
      limit(n){limit=n;return this;},startAfter(id){cursor=id;return this;},
      async get(){
        const compare=(a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b));
        return {docs:[...docs].filter(([id,game])=>['durak','ofc'].includes(game)&&(cursor===undefined||compare(id,cursor)>0))
          .map(([id])=>id).sort(compare).slice(0,limit).map(id=>({id}))};
      }
    };
  };
  return db;
}

test('deploy scan covers full card-game history and orphaned lobby entries, paginates once per ID and isolates other games',async()=>{
  // The IDs span all order boundaries. The last two deliberately sort
  // differently under UTF-16, whereas Firestore sorts by UTF-8.
  const ids=['a','b','c','d','e','f','g','\uE000','\u{10001}'];
  const tables=new Map(ids.filter(id=>!['c','g'].includes(id)).map((id,i)=>[id,i%2?'durak':'ofc']));
  tables.set('unrelated','poker');tables.set('g','poker');
  const rows=new Map([['a','ofc'],['c','durak'],['d','durak'],['g','ofc'],['unrelated','poker'],['\u{10001}','ofc']]);
  const db=fixture(tables,rows),seen=[];
  const statuses=['refreshed','current','missing','refreshed','restricted-legacy','refreshed','other','refreshed','refreshed'];
  const counts=await backfill(db,{pageSize:1,refresh:async(_db,id)=>{
    assert.equal(_db,db);seen.push(id);
    // Transactions may create/remove/reclassify a lobby row while paging.
    if(tables.has(id))rows.set(id,tables.get(id));else rows.delete(id);
    return {status:statuses[ids.indexOf(id)],published:['a','d','f'].includes(id),lobby:!['b','e'].includes(id),occupancy:id==='d',legacyPublic:id==='f',missingEngine:id==='a'};
  }});
  assert.deepEqual(seen,ids);
  assert.deepEqual(counts,{scanned:9,refreshed:5,published:3,lobby:7,occupancy:1,current:1,missing:1,other:1,restrictedLegacy:1,legacyPublic:1,missingEngine:1});
  seen.length=0;const again=await backfill(db,{pageSize:2,refresh:async(_db,id)=>{seen.push(id);return {status:'current'};}});
  assert.deepEqual(seen,ids.filter(id=>!['c','g'].includes(id)));assert.equal(again.published,0);assert.equal(again.lobby,0);
});

test('an unverified card projection fails the release instead of silently skipping an unreadable table',async()=>{
  const db=fixture(new Map([['idle','ofc']]),new Map());
  await assert.rejects(backfill(db,{refresh:async()=>({status:'unknown'})}),/did not verify/);
  await assert.rejects(backfill(db,{refresh:async()=>{throw Error('Missing projection input');}}),/Missing projection input/);
});

test('the deploy scan rebuilds real public and lobby projections for idle, completed, missing-engine and legacy tables without touching play',async()=>{
  const C=require('../cardGamesCore'),lobby=require('../tableLobbyView');
  const records=new Map(),writes=[];
  const privateUid='bot_abc0123456789abcdef01234';
  const newEngine=(type,status)=>{
    const engine=C.newTable(type,{tableName:'Evening table',maxPlayers:3,buyIn:100,stake:5,deckSize:36},'host','club',1);
    Object.assign(engine,{status,seq:31,handN:3,turnStartedAt:72,autoStartAt:920,pot:19});
    engine.players[privateUid]={uid:privateUid,name:'River',isBot:true,fundingUid:'funding-account',seatIndex:0,inHand:false,stack:121,
      cards:[{id:'private-card',v:12,suit:'heart'}],pending:[],top:[],mid:[],bot:[],disc:[]};
    // Old records can retain fields that belong to a different game. None
    // of those fields is a public card in this game.
    const stale={id:'private-card',v:12,suit:'heart'};
    if(type==='ofc'){engine.trumpCard=stale;engine.pairs=[{by:privateUid,a:stale,d:null}];}
    else engine.players[privateUid].top=[stale];
    if(status==='showdown')engine.lastResults={rows:[{uid:privateUid,name:'River',pts:1,stack:121,isBot:true,manualControl:'private-control'}],endedAt:900};
    return engine;
  };
  for (const [id,game,status] of [['idle','durak','setup'],['finished','ofc','showdown'],['missing','durak','setup'],['old','ofc','setup']]) {
    const engine=newEngine(game,status);
    const pub={...structuredClone(engine),privateEngineNote:'private-note'};
    if(id==='old')delete pub.cardGameVersion;
    records.set('tables/'+id,pub);records.set('tableLobbyViews/'+id,{type:game,privateEngineNote:'private-note'});
    if(!['missing','old'].includes(id))records.set('tables/'+id+'/priv/_engine',engine);
  }
  records.set('tables/restricted',{type:'durak',authorityVersion:1,privateEngineNote:'private-note'});
  records.set('tableLobbyViews/restricted',{type:'durak',authorityVersion:2,privateEngineNote:'private-note'});
  records.set('tableLobbyViews/orphan',{type:'ofc',authorityVersion:2});
  records.set('tables/replaced',{type:'poker',authorityVersion:2,clubId:'other-club',players:{}});
  records.set('tableLobbyViews/replaced',{type:'ofc',privateEngineNote:'private-note'});
  records.set('memberships/human_club',{balance:101});records.set('gameLog/last',{result:21});
  const before=structuredClone(records);
  const docs=(collection)=>new Map([...records].filter(([key])=>key.split('/').length===2&&key.startsWith(collection+'/')).map(([key,v])=>[key.split('/')[1],v.type]));
  const db=fixture(docs('tables'),docs('tableLobbyViews'));
  const ref=path=>({path,collection:name=>({doc:id=>ref(path+'/'+name+'/'+id)})});
  const snap=r=>({exists:records.has(r.path),data:()=>structuredClone(records.get(r.path))});
  db.doc=ref;
  db.runTransaction=async fn=>{
    const pending=[];
    const tx={
      get:async r=>{assert.equal(pending.length,0);return snap(r);},
      getAll:async(...refs)=>{assert.equal(pending.length,0);return refs.map(snap);},
      set:(r,value)=>pending.push(()=>{writes.push(r.path);records.set(r.path,structuredClone(value));}),
      update:(r,patch)=>pending.push(()=>{assert.deepEqual(Object.keys(patch),['seatCounts']);writes.push(r.path);Object.assign(records.get(r.path),structuredClone(patch));}),
      delete:r=>pending.push(()=>{writes.push(r.path);records.delete(r.path);})
    };
    const result=await fn(tx);pending.forEach(write=>write());return result;
  };
  const counts=await backfill(db,{pageSize:2});
  assert.equal(counts.published,4);assert.equal(counts.occupancy,2);assert.equal(counts.lobby,7);
  assert.equal(counts.legacyPublic,1);assert.equal(counts.restrictedLegacy,1);assert.equal(counts.missingEngine,1);
  for(const id of ['idle','finished','old','missing']){
    const pub=records.get('tables/'+id),row=records.get('tableLobbyViews/'+id);
    assert.deepEqual(row,lobby.project(pub));assert.equal(Object.keys(row.players).length,1);
    for(const field of ['seq','handN','turnStartedAt','autoStartAt','pot','status'])assert.equal(pub[field],before.get('tables/'+id)[field]);
    assert.doesNotMatch(JSON.stringify({pub,row}),/private-card|private-note|private-control|funding-account|isBot|bot_[a-f0-9]{24}/);
    const engine=records.get('tables/'+id+'/priv/_engine');
    if(engine){
      const {seatCounts,...playState}=engine;
      assert.ok(seatCounts);assert.deepEqual(playState,before.get('tables/'+id+'/priv/_engine'));
    }
  }
  for(const path of ['tables/restricted','tables/replaced','memberships/human_club','gameLog/last'])assert.deepEqual(records.get(path),before.get(path));
  assert.equal(records.has('tableLobbyViews/orphan'),false);assert.equal(records.has('tableLobbyViews/restricted'),false);
  assert.deepEqual(records.get('tableLobbyViews/replaced'),lobby.project(records.get('tables/replaced')));
  writes.length=0;await backfill(db,{pageSize:1});assert.deepEqual(writes,[],'rerun is read-only after repair');
});
