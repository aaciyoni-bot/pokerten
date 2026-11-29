'use strict';

// Read IDs only. An old lobby document can outlive its table or refer to an ID
// now owned by a different game, so the source and lobby both seed this scan.
async function* cardIds(db, collection, pageSize) {
  let cursor;
  for (;;) {
    let query=db.collection(collection).where('type','in',['durak','ofc']).orderBy('__name__').select().limit(pageSize);
    if (cursor!==undefined) query=query.startAfter(cursor);
    const page=await query.get();
    for (const doc of page.docs) yield doc.id;
    if (page.docs.length<pageSize) return;
    cursor=page.docs.at(-1).id;
  }
}

// Firestore orders document IDs by their UTF-8 bytes. A two-way merge avoids
// holding the full list of live tables in memory or updating the same ID twice.
async function* allCardIds(db,pageSize) {
  const tables=cardIds(db,'tables',pageSize),lobby=cardIds(db,'tableLobbyViews',pageSize);
  let [table,row]=await Promise.all([tables.next(),lobby.next()]);
  while (!table.done || !row.done) {
    const order=table.done ? 1 : row.done ? -1 : Buffer.compare(Buffer.from(table.value),Buffer.from(row.value));
    yield order<=0 ? table.value : row.value;
    [table,row]=await Promise.all([order<=0 ? tables.next() : table,order>=0 ? lobby.next() : row]);
  }
}

async function backfill(db,{pageSize=100,refresh=require('./cardGames').__cardInternals.refreshViewerState}={}) {
  if (!Number.isSafeInteger(pageSize) || pageSize<1) throw Error('Invalid card projection page size');
  const counts={scanned:0,refreshed:0,published:0,lobby:0,occupancy:0,current:0,missing:0,other:0,restrictedLegacy:0,legacyPublic:0,missingEngine:0};
  const statuses={refreshed:'refreshed',current:'current',missing:'missing',other:'other','restricted-legacy':'restrictedLegacy'};
  for await (const id of allCardIds(db,pageSize)) {
    // The helper re-reads the current source, lobby and canonical private
    // state in a single transaction. A stale scan is never used as game data.
    const result=await refresh(db,id);
    if (!result || !Object.hasOwn(statuses,result.status)) throw Error('Card-game projection refresh did not verify a table');
    counts.scanned++;
    counts[statuses[result.status]]++;
    for (const field of ['published','lobby','occupancy','legacyPublic','missingEngine']) if(result[field]===true)counts[field]++;
  }
  return counts;
}
module.exports={backfill};
