// WORLD Chinese Poker only. The version can also change when another seat
// joins. A timer correction must not erase the same deal. Check expiry at submit.
function ofcDeal505(t,seatId){
 const me=t?.players?.find(p=>p.me);
 if(!t?.turn||t.game!=='OFC'||t.phase!=='card'||!me||me.waiting||t.turnId!==me.id||!seatId)return null;
 const ids=cards=>(cards||[]).map(c=>c.id);
 return JSON.stringify([seatId,me.id,t.pool,t.handId||t.version,t.street,t.need,
  ids(me.top),ids(me.mid),ids(me.bot),ids(t.pending).sort()]);
}
function ofcReceipt505(t,seatId,move){
 if(!move||t?.game!=='OFC'||seatId!==move.seatId||t.handId!==move.handId||t.pool!==move.pool)return '';
 if(ofcDeal505(t,seatId)===move.key)return 'pending';
 const p=t.players?.find(p=>p.me&&p.id===move.owner);
 if(!p)return '';
 const has=(list,id)=>list?.some(c=>!c.hidden&&c.id===id);
 // Never report success based only on HTTP success or a version change.
 // Check exact rows and the complement of the pending cards on our own seat.
 const ok=Object.entries(move.placed).every(([id,row])=>has(p[row],id))&&
  move.discards.every(c=>!['top','mid','bot'].some(k=>has(p[k],c.id))&&
   (!Array.isArray(t.myDiscards)||has(t.myDiscards,c.id)));
 return ok?'matched':'different';
}
// A lost response does not imply a lost move. Fetch the authoritative table
// before any retry. Never retry across a hand, turn, row, card or seat change.
async function submitOFC505(t,extra,current,serverTime){
 const {seatId,placements}=extra, key=ofcDeal505(t,seatId);
 const read=()=>window.fb.fx('pkWorld',{op:'table',seatId});
 const transient=e=>['failed-precondition','unavailable','aborted','deadline-exceeded','internal','unknown'].includes(String(e?.code||'').replace(/^functions\//,''));
 let before=t;
 for(let attempt=0;attempt<2;attempt++){
  if(!current())throw Error('Session changed');
  if(!key||!before.version||extra.version!==t.version||before.deadline&&serverTime()>=before.deadline)return read();
  try{
   return await window.fb.fx('pkWorld',{op:'table',seatId,action:'place',version:before.version,placements});
  }catch(err){
   if(!current()||!transient(err))throw err;
   const result=await read();
   const next=result?.table;
   if(attempt||!current()||!t.handId||result?.playVersion!==1||result.seat?.id!==seatId||
     ofcDeal505(next,seatId)!==key||!Number.isFinite(result.serverNow)||!Number.isFinite(next.deadline)||
     next.deadline-Math.max(result.serverNow,serverTime())<1100||
     (String(err.code).endsWith('failed-precondition')&&next.version===before.version))return result;
   before=next;
  }
 }
}
