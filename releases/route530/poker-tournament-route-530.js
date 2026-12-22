(function(root){
'use strict';
const fresh=s=>!!s&&s.metadata?.fromCache!==true;
const data=s=>fresh(s)&&s.exists()?s.data():null;
const okTable=(s,torId,clubId,source)=>{const t=data(s);return t&&s.id!==source&&t.tournamentId===torId&&t.clubId===clubId&&t.authorityVersion===2&&!t.archived&&!t.tournament?.finished&&Object.keys(t.players||{}).length>0;};
// Routing is read-only. The server remains solely responsible for seat moves.
async function resolve({readTournament,readTable,listTables,torId,clubId,uid,source,sourceGone}){
 const view=data(await readTournament(torId));
 if(!view||view.clubId!==clubId||view.authorityVersion!==2||view.game!=='poker')return null;
 if(view.status==='done'||view.status==='cancelled')return sourceGone?{kind:'finished'}:null;
 if(view.status!=='running')return null;
 const entrant=view.players?.[uid];
 if(entrant&&!entrant.out&&!entrant.removed){
  if(!entrant.tableId||entrant.tableId===source)return null;
  const snap=await readTable(entrant.tableId);
  if(!okTable(snap,torId,clubId,source)||snap.id!==entrant.tableId)return null;
  const seat=snap.data().players?.[uid];
  if(!seat||['out','left'].includes(seat.status))return null;
  return{kind:'transfer',table:{...snap.data(),docId:snap.id}};
 }
 if(!sourceGone)return null;
 // A spectator of a deleted table has no active assigned seat. Follow the
 // remaining public tournament table, without issuing any seat/entry command.
 const rows=await listTables(torId,clubId);
 if(!fresh(rows))return null;
 const options=(rows.docs||[]).filter(s=>okTable(s,torId,clubId,source));
 options.sort((a,b)=>Number(!!b.data().tournament?.final)-Number(!!a.data().tournament?.final)||a.id.localeCompare(b.id));
 for(const candidate of options){
  const snap=await readTable(candidate.id);
  if(okTable(snap,torId,clubId,source)&&snap.id===candidate.id)return{kind:'transfer',table:{...snap.data(),docId:snap.id}};
 }
 return null;
}
function watch({read,deliver,delay=1500,deadline=6000,schedule=setTimeout,cancel=clearTimeout}){
 let stopped=false,timer=null,timeout=null;
 const attempt=async()=>{
  if(stopped)return;
  try{
   const result=await Promise.race([Promise.resolve().then(read),new Promise((_,reject)=>{timeout=schedule(()=>reject(Error('route-timeout')),deadline);})]);
   if(stopped)return;
   if(result){stopped=true;deliver(result);return;}
  }catch(_){/* No game action is retried: only read-only routing. */}
  finally{cancel(timeout);timeout=null;}
  if(!stopped)timer=schedule(attempt,delay);
 };
 attempt();
 return()=>{stopped=true;cancel(timer);cancel(timeout);};
}
const api={resolve,watch};if(typeof module==='object'&&module.exports)module.exports=api;else root.PokerTournamentRoute530=api;
})(typeof window==='object'?window:globalThis);
