// FIVE-O display history. Only a seated server projection can add a result.
// The wallet, payouts and eligibility always come from the existing server.
const fiveSession503=(()=>{
 const memory=new Map(), cap=50, int=Number.isSafeInteger;
 const cash=n=>int(n)?n:Math.round(n*100)/100;
 const amount=n=>Number.isFinite(n)&&n>=0;
 const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
 const seat=v=>v===0||v===1;
 const score=v=>Array.isArray(v)&&v.length===2&&v.every(n=>int(n)&&n>=0&&n<=5);
 const phase=v=>['waiting','play','round','done'].includes(v);
 // Namespace by the full account/scope pair without writing either identifier.
 function storageKey(uid,scope){
  const pair=JSON.stringify([uid,scope]);
  let a=1779033703,b=3144134277,c=1013904242,d=2773480762;
  for(let i=0;i<pair.length;i++){
   const x=pair.charCodeAt(i);
   a=b^Math.imul(a^x,597399067); b=c^Math.imul(b^x,2869860233);
   c=d^Math.imul(c^x,951274213); d=a^Math.imul(d^x,2716044179);
  }
  return 'pt-five-session:503:'+ [a,b,c,d].map(n=>(n>>>0).toString(36)).join('.');
 }
 function valid(s){
  if(s===null)return true;
  if(!s||!id(s.id)||!seat(s.seat)||!phase(s.phase)||!int(s.version)||s.version<1||
     !int(s.match)||s.match<1||!int(s.stake)||s.stake<1||![1,3].includes(s.bestOf)||
     !int(s.fromMatch)||s.fromMatch<1||s.fromMatch>s.match||
     ![s.start,s.before,s.balance].every(amount)||![0,s.stake].includes(s.reserved)||
     ![s.wins,s.draws,s.losses].every(n=>int(n)&&n>=0)||s.played!==s.wins+s.draws+s.losses||
     s.played>s.match||s.net!==(s.wins-s.losses)*s.stake||
     typeof s.partial!=='boolean'||typeof s.ended!=='boolean'||s.stale||
     !Array.isArray(s.history)||s.history.length!==Math.min(s.played,cap))return false;
  return s.history.every((item,i,h)=>item&&int(item.match)&&item.match>(i?h[i-1].match:0)&&
   item.match<=s.match&&amount(item.before)&&amount(item.after)&&
   [-s.stake,0,s.stake].includes(item.net)&&score(item.score));
 }
 function read(key,now){
  let rec=memory.get(key);
  try{
   const raw=localStorage.getItem(key);
   if(raw&&raw.length<32768){
    const stored=JSON.parse(raw);
    if(int(stored.at)&&stored.at>=0&&stored.at<=now+300000&&(!rec||stored.at>rec.at)&&
       valid(stored.current)&&valid(stored.last)&&!stored.current?.ended&&
       (!stored.last||stored.last.ended))rec=stored;
   }
  }catch{}
  return rec||{at:0,current:null,last:null};
 }
 function save(key,at,current,last,changed){
  const record={at,current,last};
  memory.set(key,record);
  if(changed)try{localStorage.setItem(key,JSON.stringify(record))}catch{}
  return current||last;
 }
 return function fiveSession503(uid,scope,r){
  if(!uid||typeof uid!=='string'||!id(scope)||!int(r?.serverNow)||!amount(r.balance))return null;
  const t=r.table;
  if(t!==null&&(!t||t.observing||!seat(t.seat)||t.scope!==scope||!id(t.id)||
     !phase(t.phase)||!int(t.stake)||t.stake<=0||!int(t.match)||t.match<1||
     !int(t.version)||t.version<1||t.phase==='done'&&t.winner!==null&&!seat(t.winner)))return null;
  const key=storageKey(uid,scope), at=r.serverNow, rec=read(key,at), old=rec.current;
  let last=rec.last;
  const same=!!t&&t.id===old?.id&&t.seat===old.seat&&t.stake===old.stake;
  // A delayed poll must never undo an accepted rematch or resurrect a seat.
  // A server "stale" flag is different: its attached projection is current.
  if(same?(t.match<old.match||t.version<old.version||
      t.match===old.match&&old.phase==='done'&&t.phase!=='done'||
      t.version===old.version&&at<rec.at):
     (at<rec.at||t&&t.id===last?.id))return {stale:true};
  if(!t){
   if(old&&old.phase!=='waiting'){
    // If the seat expired offline, a wallet change alone cannot prove a win.
    const missing=old.phase!=='done';
    last={...old,ended:true,reserved:0,partial:old.partial||missing,
     balance:missing?r.balance:old.balance};
   }
   return save(key,at,null,last,!!old);
  }
  const {stake,match,version}=t, done=t.phase==='done', waiting=t.phase==='waiting';
  const reserved=done||waiting?0:stake;
  const net=!done||t.winner===null?0:t.winner===t.seat?stake:-stake;
  const opening=cash(r.balance+reserved-net);
  const paid=same&&old.phase!=='waiting', continuing=paid&&old.match===match;
  if(!continuing&&opening<0)return null;
  if(!same&&old?.phase==='done')last={...old,ended:true};
  const s=paid?{...old}:{id:t.id,seat:t.seat,stake,bestOf:t.options?.bestOf===3?3:1,
   start:opening,fromMatch:match,wins:0,draws:0,losses:0,played:0,net:0,history:[],ended:false};
  Object.assign(s,{match,version,phase:t.phase,reserved,before:continuing?old.before:opening,
   balance:continuing&&old.phase==='done'?old.balance:r.balance});
  // Count one funded match, never a round in a best-of-three or a rematch vote.
  if(done&&(!continuing||old.phase!=='done')){
   const points=s.bestOf===3?t.score:t.result?.wins;
   if(!score(points))return null;
   const row={match,before:s.before,after:r.balance,net,score:[points[t.seat],points[1-t.seat]]};
   s.history=s.history.concat(row).slice(-cap);
   s[net>0?'wins':net<0?'losses':'draws']++;
   s.played++;
   s.net+=net;
  }
  s.partial=s.played<match-(done?0:1);
  return save(key,at,s,last,!same||old.version!==version||old.balance!==s.balance||old.phase!==s.phase);
 };
})();
