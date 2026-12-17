// Only in the offline preview and synthetic UI tests. Never loaded in either published client.
(()=>{
 const rules=window.PTFiveRules;
 const mock=window.fb.fx;
 const local=new Map();
 const players=[{name:'Alex Morgan',avatarSeed:'av3d::designer',country:'IL'},{name:'Practice CPU',avatarSeed:'av3d::pt771-06',country:'GB'}];
 const gameFor=key=>{
  if(!local.has(key))local.set(key,{balance:12500});
  return local.get(key)
 };
 const cpuMove=g=>{
  const v=rules.view(g,1),card=v.draw;
  const prefer=i=>{
   const hand=v.boards[1].cards.filter((c,j)=>j%5===i&&c);
   if(hand.length===4)return rules.rank(hand.concat(card)).value;
   return hand.reduce((p,c)=>p+(c[0]===card[0]?18:c[1]===card[1]?4:0),Math.random());
  };
  const best=v.legal.map(i=>[i,prefer(i)]).sort((a,b)=>b[1]-a[1]);
  rules.place(g,1,best[0][0]);
 };
 function state(s){
  const t=s.t;
  if(!t)return null;
  return {...t,...rules.view(s.g,0),players};
 }
 function changed(s,was){
  const g=s.g;
  ++s.t.version;
  s.t.deadline=Date.now()+({play:30000,round:8000,done:90000})[g.phase];
  if(g.phase==='done'&&was!=='done')s.balance+=g.winner===0?2*s.t.stake:g.winner===1?0:s.t.stake;
 }
 // This file ships only with the interactive practice fixture. Its separate
 // demonstration match is unrelated to the practice player's chips or cards.
 let simulation;
 if(window.PTFivePreview===true){
  const user=window.fb.auth.currentUser;
  user.emailVerified=true;user.email='preview'+'@'+'example.invalid';
  window.fb.viewerGrant={uid:user.uid,email:user.email,god:true,generation:1,expiresAt:Date.now()+86400000};
 }
 function observe({action,scope}){
  const id='sample-'+scope, now=Date.now();
  if(!simulation||simulation.id!==id||simulation.g.phase!=='play'&&now>simulation.deadline){
   const g=rules.newGame({jokers:true,doubleHidden:true,bestOf:1});
   for(let i=0;i<24;i++)rules.place(g,g.turn,rules.legal(g,g.turn)[0]);
   simulation={g,id,deadline:now+4000};
  }
  const {g}=simulation;
  if(action==='watch'&&now>=simulation.deadline&&g.phase==='play'){
   rules.place(g,g.turn,rules.legal(g,g.turn)[0]);simulation.deadline=now+(g.phase==='play'?4000:9000);
  }
  const row={id,scope,version:g.moves+1,phase:g.phase,options:g.options,deadline:simulation.deadline,stake:scope==='world'?100:10,
    players:[{name:'Leo',avatarSeed:'av3d::pt771-06',country:'GB'},{name:'Maya',avatarSeed:'av3d::artist',country:'US'}],humans:2,bots:0};
  if(action==='list')return {serverNow:now,tables:[row],cursor:null};
  return {serverNow:now,table:{...rules.view(g,null),...row,observing:true,draw:g.draw,boards:g.boards.map(b=>({cards:b.cards.slice()}))}};
 }
 window.fb.fx=async(name,r)=>{
  if(name==='fiveOAdmin'&&window.PTFivePreview===true)return observe(r);
  if(name==='pkWorld')return {...await mock(name,r),balance:gameFor('world').balance};
  if(name!=='fiveO')return mock(name,r);
  const {scope,action,stake,options}=r,s=gameFor(scope);
  if(action==='join'&&!s.t&&s.balance>=stake){
   s.g=rules.newGame(options);
   s.balance-=stake;
   s.t={id:'offline-'+scope,stake,scope,version:1,deadline:Date.now()+30000};
  }else if(s.t){
   const g=s.g,was=g.phase;
   if(Date.now()>=s.t.deadline){
    if(was==='play')rules.place(g,g.turn,rules.legal(g,g.turn)[0]);
    if(was==='round')rules.nextRound(g);
    if(was==='done')s.t=null;
    if(s.t)changed(s,was);
   }else if(action==='place'&&r.version===s.t.version){
    rules.place(g,0,r.column);changed(s,was);
   }else if(action==='rematch'&&r.version===s.t.version&&was==='done'){
    if(r.yes&&s.balance<s.t.stake)throw Object.assign(Error('Not enough chips'),{code:'functions/failed-precondition'});
    rules.rematch(g,0,r.yes);
    if(g.phase==='play')s.balance-=s.t.stake;
    changed(s,was);
   }else if(action==='leave'&&was==='done')s.t=null;
   else if(action==='get'&&was==='play'&&g.turn===1){
    cpuMove(g);changed(s,was);
   }else if(action==='get'&&was==='done'&&g.votes[1]===null&&!g.votes.includes(false)&&s.balance>=s.t.stake){
    rules.rematch(g,1,true);if(g.phase==='play')s.balance-=s.t.stake;changed(s,was);
   }
  }
  return {balance:s.balance,serverNow:Date.now(),table:state(s),tables:[]};
 };
 window.addEventListener('popstate',()=>window.ptFiveBack?.());
})();
