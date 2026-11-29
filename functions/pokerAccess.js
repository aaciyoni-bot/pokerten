'use strict';
const {restrictedCallable}=require('./godIdentity');
const crypto=require('node:crypto');
const {onCall}=require('firebase-functions/v2/https');
const A=require('./pokerAuthority'),C=require('./pokerCore'),{prepareLedger}=require('./pokerLedger');
const {key,fail,cash,number,root,member,command,capacity}=A;
const opts={region:'us-central1'};
const {botName}=require('./botNames');
const {session:botSession,cashBotBuyIn,cashMinimum,fixedCashLineup}=require('./botSessions');
const {normalizeWaitlist}=require('./pokerWaitlist');
const {appearance}=require('./pokerIdentity');
const available=()=>require('./pokerSecurity').requirePokerAvailable();
function botEntryCost(s,amount){
 if(s.spinMode)return s.spinBuyIn;
 if(amount===undefined)return cashBotBuyIn(s);
 if(typeof amount!=='number')fail('invalid-argument','Enter a numeric buy-in per bot');
 const bb=(s.blinds??0.5)*2;
 return cash(number(amount,NaN,cashMinimum(s,bb),s.maxBuyIn??200*bb));
}
function resumeBustedBots(patch,players,now){
 for(const p of Object.values(players||{})){
  if(!p.isBot||p.stack!==0||!p.sitOut||p.status!=='sitout')continue;
  patch['players.'+p.uid+'.sitOut']=false;
  patch['players.'+p.uid+'.status']='busted';
  patch['players.'+p.uid+'.bustedAt']=now;
 }
}
function tableSettings(raw={}){
 const s={};for(const [k,min,max,def]of [['blinds',.01,100000,.5],['minBuyIn',.01,10000000,40],['maxBuyIn',.01,10000000,200],['minBuyInBB',0,100000,0],['maxBuyInBB',0,100000,0],['maxPlayers',2,9,6],['autoStart',2,9,2],['actionTime',10,120,30],['rakePercent',0,20,0],['rakeCap',0,100000,0],['ante',0,100000,0],['bombEvery',0,1000,0],['bombAnte',0,100,2],['leaveNoticeMins',0,120,0],['leaveNoticeBB',0,100000,0],['spinBuyIn',.01,100000,50],['spinStack',10,10000000,1000],['spinLevelSec',30,3600,180]])s[k]=number(raw[k],def,min,max);
 for(const k of ['isDealerChoice','straddle','spinMode','runTwice','autoMuck'])s[k]=raw[k]===true;
 if(raw.maxRuns!==undefined&&![2,3].includes(raw.maxRuns))fail('invalid-argument','Choose two or three runouts');
 if(s.spinMode)s.runTwice=false;
 if(s.runTwice&&raw.maxRuns===3&&!s.spinMode)s.maxRuns=3;
 s.omahaPotLimit=raw.omahaPotLimit!==false;s.baseGameType=String(raw.baseGameType||'NLH').replace(/^Omaha([4567])$/,'Omaha $1');if(!C.GAME_CARDS[s.baseGameType])fail('invalid-argument','Unknown poker game');
 if(s.baseGameType==='Omaha 7'){
  if(s.spinMode)fail('invalid-argument','PLO7 is not available in Spin & Cash');
  s.maxPlayers=Math.min(5,s.maxPlayers);s.omahaPotLimit=true;s.runTwice=false;delete s.maxRuns;
 }
 if(raw.botRotation!=null && !['automatic','fixed'].includes(raw.botRotation))fail('invalid-argument','Unknown bot rotation mode');
 if(!s.spinMode && raw.botRotation==='fixed')s.botRotation='fixed';
 if(s.maxBuyIn<s.minBuyIn)fail('invalid-argument','Maximum is below minimum');s.maxPlayers=capacity(s);s.autoStart=Math.min(Math.floor(s.autoStart),s.maxPlayers);s.serverEngine=true;
 s.aofEvery=raw.aofEvery==='orbit'?'orbit':number(raw.aofEvery,0,0,1000,true);s.name=String(raw.name||'').slice(0,60);
 if(s.spinMode)Object.assign(s,{maxPlayers:3,autoStart:3,rakePercent:0});return s;
}
exports.pkTableCreate=restrictedCallable(onCall,opts,
 d => (d.botCount != null && Number(d.botCount) !== 0) || d.botBuyIn != null || d.settings?.botRotation != null,async r=>{available();return command(r,'table-create',async(tx,db,uid,now)=>{
 const cid=key(r.data.clubId),club=await A.tableManager(tx,db,cid,r),s=tableSettings(r.data.settings),n=r.data.botCount==='full'?s.maxPlayers:number(r.data.botCount,0,0,s.maxPlayers,true);
 A.assertClubOpen(club);
 if(r.data.manual!==true)fail('failed-precondition','Open tables manually from the lobby. Reload the app before creating a table.');
 const id='secure_'+crypto.createHash('sha256').update(uid+':'+r.data.requestId).digest('hex').slice(0,28),ref=db.doc('tables/'+id),old=await tx.get(ref);if(old.exists)return{ok:true,tableId:id};
 const players={},cost=botEntryCost(s,r.data.botBuyIn);
 if(!s.spinMode&&r.data.botBuyIn!==undefined)s.botBuyIn=cost;
 const write=await prepareLedger(db,tx,cid,n?[{type:'credit',uid:club.ownerUid,amount:-cash(n*cost)}]:[],id,now);
 for(let i=0;i<n;i++){const bid='bot_'+id+'_'+i;players[bid]={uid:bid,name:botName(bid,Object.values(players).map(p=>p.name)),isBot:true,...botSession(bid,now),fundingUid:club.ownerUid,botStyle:['tight','balanced','aggressive'][i%3],seatIndex:i,stack:s.spinMode?s.spinStack:cost,buyTotal:s.spinMode?0:cost,spinPaid:s.spinMode?cost:0,bet:0,status:'active',cards:[],cardCount:0};}
 write();tx.set(ref,{authorityVersion:2,type:'poker',botLobbyExcluded:true,clubId:cid,createdBy:uid,createdAt:now,settings:s,players,chat:[],leftStacks:{},gameState:{phase:'waiting',board:[],pots:[],highestBet:0,minRaise:s.blinds*2,activeTurnUid:null,turnStartedAt:null,handN:0,__seq:0}});return{ok:true,tableId:id};
});});
exports.pkSeat=restrictedCallable(onCall,opts,
 d => ['addbot','fillbots'].includes(d.op) || d.botUid != null,async r=>{available();return command(r,'seat',async(tx,db,uid,now)=>{
 const tid=key(r.data.tableId),ref=db.doc('tables/'+tid),snap=await tx.get(ref);if(!snap.exists)fail('not-found','Table missing');const t=snap.data(),s=t.settings||{},cid=t.clubId||'main';
 if(t.authorityVersion!==2||!s.serverEngine)fail('failed-precondition','Open a protected table');await member(tx,db,cid,r);
 const us=await tx.get(db.doc('users/'+uid)),profile=us.exists?us.data():{},op=r.data.op,pl=t.players||{},p=pl[uid],idle=A.idle(t),patch={},effects=[],waiting=normalizeWaitlist(t,now),humanWaiters=waiting.filter(entry=>entry.isBot!==true);let result={ok:true},avatarEvent=null,topUpAudit=null;
 if(['join','wait','addbot','fillbots','topup','rebuy'].includes(op))await A.activeClub(tx,db,cid);
 if(t.tournamentId&&['join','topup','rebuy','addbot','fillbots'].includes(op))fail('failed-precondition','Use tournament registration');
 if(t.closeRequested&&['join','topup','rebuy','addbot','fillbots','wait'].includes(op))fail('failed-precondition','This table is closing after the current hand');
 if(op==='fillbots'){
  const c=await A.tableManager(tx,db,cid,r),funding=key(c.ownerUid),cap=capacity(s);
  if(s.spinMode&&t.spin)fail('failed-precondition','Spin already started');
  const n=cap-Object.keys(pl).length;if(n<=0)return{ok:true,added:0};
  if(humanWaiters.length)fail('failed-precondition','Waiting players have priority over bots');
  if(r.data.expectedSeats!==undefined&&r.data.expectedSeats!==n)fail('failed-precondition','Open seats changed. Choose the bot buy-in again.');
  const buy=botEntryCost(s,r.data.amount);
  const taken=new Set(Object.values(pl).map(p=>p.seatIndex)),names=Object.values(pl).map(p=>p.name);
  for(let i=0;i<n;i++){let seat=0;while(taken.has(seat))seat++;taken.add(seat);
   const who='bot_'+crypto.createHash('sha256').update(uid+':'+r.data.requestId+':'+i).digest('hex').slice(0,24),name=botName(who,names);names.push(name);
   patch[`players.${who}`]={uid:who,name,avatarSeed:who,seatIndex:seat,stack:s.spinMode?s.spinStack:buy,buyTotal:s.spinMode?0:buy,spinPaid:s.spinMode?buy:0,bet:0,status:idle?'active':'waiting',cards:[],cardCount:0,hasActed:false,actionText:'',isBot:true,...botSession(who,now),fundingUid:funding,botStyle:['tight','balanced','aggressive'][i%3],lastSeen:now};
  }
  effects.push({type:'credit',uid:funding,amount:-cash(n*buy)});result.added=n;
 }else if(op==='join'||op==='addbot'){
  let who=uid,funding=uid,name=profile.username||'Player';if(op==='addbot'){const c=await A.tableManager(tx,db,cid,r);funding=key(c.ownerUid);who='bot_'+crypto.createHash('sha256').update(uid+r.data.requestId).digest('hex').slice(0,24);name=botName(who,Object.values(pl).map(p=>p.name));}
  if(pl[who])return result;
  if(op==='join'){
   if(r.data.fromWaitlist&&humanWaiters[0]?.uid!==uid)fail('failed-precondition','Waiting list changed');
   if(humanWaiters.length&&humanWaiters[0].uid!==uid)fail('failed-precondition','Waiting players have priority. Join the waitlist.');
  }else if(humanWaiters.length)fail('failed-precondition','Waiting players have priority over bots');
  const cap=capacity(s),taken=new Set(Object.values(pl).map(p=>p.seatIndex));if(Object.keys(pl).length>=cap||s.spinMode&&t.spin)fail('failed-precondition','Table is full or Spin started');
  let seat=Number.isInteger(r.data.seatIndex)&&r.data.seatIndex>=0&&r.data.seatIndex<cap&&!taken.has(r.data.seatIndex)?r.data.seatIndex:0;while(taken.has(seat)&&seat<cap)seat++;if(seat>=cap)fail('failed-precondition','No seat available');
  const min=cashMinimum(s),max=s.maxBuyIn??200*s.blinds*2,buy=s.spinMode?s.spinBuyIn:op==='addbot'?botEntryCost(s,r.data.amount):number(r.data.amount,NaN,min,max);
  const last=t.leftStacks?.[who];if(last&&now-last.at<43200000&&buy<last.amount)fail('failed-precondition','Return with at least your previous stack');effects.push({type:'credit',uid:funding,amount:-buy});
  patch[`players.${who}`]={uid:who,name,...(op==='join'&&!s.spinMode?{seatStartedAt:now}:{}),...appearance(op==='addbot'?{}:profile,who),seatIndex:seat,stack:s.spinMode?s.spinStack:buy,buyTotal:s.spinMode?0:buy,spinPaid:s.spinMode?buy:0,bet:0,status:idle?'active':'waiting',cards:[],cardCount:0,hasActed:false,actionText:'',isBot:op==='addbot',...(op==='addbot'?{...botSession(who,now),fundingUid:funding,botStyle:['tight','balanced','aggressive'][Object.keys(pl).length%3]}:{}),lastSeen:now};patch[`leftStacks.${who}`]=null;patch.waitlist=waiting.filter(w=>w.uid!==who);
 }else if(op==='wait'||op==='unwait'){
  let humans=humanWaiters.filter(entry=>entry.uid!==uid);const bots=waiting.filter(entry=>entry.isBot===true&&entry.uid!==uid);
  if(op==='wait'&&!p){
   const previous=humanWaiters.find(entry=>entry.uid===uid);if(!previous&&humans.length>=30)fail('resource-exhausted','Waiting list full');
   const keep=Number.isFinite(previous?.buyAmt) && r.data.heartbeat===true;
   const entry={uid,name:profile.username||'Player',at:previous?.at??now,seenAt:now,buyAmt:keep?previous.buyAmt:number(r.data.amount,cashMinimum(s),cashMinimum(s),s.maxBuyIn)};
   humans=previous?humanWaiters.map(item=>item.uid===uid?entry:item):[...humans,entry];
  }
  patch.waitlist=[...humans,...bots.slice(0,Math.max(0,30-humans.length))];
 }else if(op==='chat'){
  if(t.chatMuted)await A.tableManager(tx,db,cid,r);const text=String(r.data.text||'').trim();if(!text||text.length>240)fail('invalid-argument','Message must be 1–240 characters');patch.chat=[...(t.chat||[]).slice(-59),{uid,name:profile.username||'Player',text,at:now,emoji:String(r.data.emoji||'').slice(0,12),gift:String(r.data.gift||'').slice(0,30),giftE:String(r.data.giftE||'').slice(0,12),to:String(r.data.to||'').slice(0,128)}];
 }else if(op==='floor'){
  const last=(t.chat||[]).filter(m=>m.uid===uid&&m.floor).at(-1);if(last&&now-last.at<60000)fail('resource-exhausted','Floor already called — please wait');
  const entry={uid,name:profile.username||'Player',at:now};patch.floorCall=entry;patch.chat=[...(t.chat||[]).slice(-59),{...entry,text:'',floor:true}];
 }else if(op==='topup'||op==='rebuy'){
  let seatUid=uid,seat=p,payer=uid;
  const forBot=op==='topup' && r.data.botUid!==undefined;
  if(forBot){
   await A.tableManager(tx,db,cid,r);
   seatUid=key(r.data.botUid,'bot');seat=pl[seatUid];
   if(t.type!=='poker'||t.archived||!seat||seat.uid!==seatUid||seat.isBot!==true||seat.lineupRequest||seat.leaveReq||seat.leavingAt||seat.status==='out')fail('failed-precondition','This bot is no longer available for a top-up');
   payer=A.payee(seat);
  }
  if(!seat)fail('failed-precondition','You are not seated');
  if(s.spinMode)fail('failed-precondition','Spin does not allow top-ups');
  if(op==='rebuy'&&seat.stack>0)fail('failed-precondition','Use Add chips while you still have chips');
  if(op==='rebuy'&&seat.pendingTopUp>0)fail('failed-precondition','Your rebuy is already queued for the next hand');
  const add=number(r.data.amount,NaN,op==='rebuy'?cashMinimum(s):.01,10000000);
  const max=s.maxBuyIn??(s.maxBuyInBB||200)*(Number(s.blinds)||0.5)*2;
  if(cash(seat.stack+(seat.bet||0)+(seat.pendingTopUp||0)+add)>max)fail('invalid-argument','Buy-in limit exceeded');
  effects.push({type:'credit',uid:payer,amount:-add});
  result.queued=!idle;
  patch[`players.${seatUid}.${idle?'stack':'pendingTopUp'}`]=cash((idle?seat.stack:seat.pendingTopUp||0)+add);
  patch[`players.${seatUid}.buyTotal`]=cash((seat.buyTotal||0)+add);
  if(idle){patch[`players.${seatUid}.status`]='waiting';patch[`players.${seatUid}.sitOut`]=false;}
  if(forBot)topUpAudit={action:'bot-topup',uid,targetUid:seatUid,fundingUid:payer,amount:add,queued:!idle,clubId:cid,tableId:tid,at:now};
 }else{
  if(!p)fail('failed-precondition','You are not seated');
  if(op==='time-bank'){
   const g=t.gameState||{};
   const sameTurn=g.handN===r.data.handN && g.turnStartedAt===r.data.turnStartedAt && g.phase===r.data.phase;
   const deadline=Number(g.turnStartedAt)+(Number(s.actionTime)||30)*1000;
   if(!sameTurn || !['preflop','flop','turn','river'].includes(g.phase) || g.activeTurnUid!==uid ||
      g.allInReveal || p.isBot || p.sitOut || p.status!=='active' || !(p.stack>0) || now>=deadline)
    fail('failed-precondition','The decision clock is no longer available.');
   if(p.timeBankHand===g.handN)fail('failed-precondition','Time bank already used this hand.');
   patch['players.'+uid+'.timeBankHand']=g.handN;
   patch['players.'+uid+'.timeBankTurn']=g.turnStartedAt;
   patch['players.'+uid+'.lastSeen']=now;
  }else if(op==='heartbeat'){
   patch[`players.${uid}.lastSeen`]=now;
   if(us.exists&&!p.isBot){
    const next=appearance(profile,uid);
    for(const [field,value]of Object.entries(next))if(p[field]!==value)patch[`players.${uid}.${field}`]=value;
    // Repair existing tournament entries too, so moving tables/results retain it.
    if(t.tournamentId&&Object.keys(patch).length>1){
     const event=await tx.get(db.doc('tournaments/'+key(t.tournamentId)));
     if(event.exists&&event.data().players?.[uid]){const record=event.data();Object.assign(record.players[uid],next);avatarEvent={ref:event.ref,record,patch:Object.fromEntries(Object.entries(next).map(([field,value])=>[`players.${uid}.${field}`,value]))};}
    }
   }
  }
  else if(op==='leave-request')patch[`players.${uid}.leaveReq`]=now;
  else if(op==='cancel-leave'){if(p.managerRemoval)fail('failed-precondition','A manager scheduled removal after this hand');patch[`players.${uid}.leaveReq`]=null;patch[`players.${uid}.leavingAt`]=null;patch[`players.${uid}.sitOutNext`]=false;}
  else if(op==='straddle'){if(!s.straddle||t.tournamentId||s.spinMode)fail('failed-precondition','Straddle unavailable');patch[`players.${uid}.straddleNext`]=r.data.enabled===true;}
  else if(op==='pause'){patch[`players.${uid}.${idle?'sitOut':'sitOutNext'}`]=true;patch[`players.${uid}.sitOutAt`]=now;}
  else if(op==='return'||op==='sitout'&&(p.sitOut||p.sitOutNext))Object.assign(patch,{[`players.${uid}.sitOut`]:false,[`players.${uid}.sitOutNext`]:false,[`players.${uid}.missed`]:0});
  else if(op==='sitout'){patch[`players.${uid}.${idle?'sitOut':'sitOutNext'}`]=true;patch[`players.${uid}.sitOutAt`]=now;}
  else fail('invalid-argument','Unknown seat operation');
 }
 const write=await prepareLedger(db,tx,cid,effects,tid,now);write();if(topUpAudit)tx.set(db.collection('_pkAudit').doc(),topUpAudit);if(avatarEvent){tx.update(avatarEvent.ref,avatarEvent.patch);tx.set(db.doc('tournamentViews/'+avatarEvent.ref.id),require('./tournamentPublicView').project(avatarEvent.record));}patch['gameState.__seq']=(t.gameState?.__seq||0)+1;tx.update(ref,patch);return result;
});});
exports.pkJoinClub=onCall(opts,async r=>{const uid=A.uid(r),cid=key(r.data?.clubId),db=require('firebase-admin/firestore').getFirestore();return db.runTransaction(async tx=>{
 const [c,m,u]=await tx.getAll(db.doc('clubs/'+cid),db.doc(`memberships/${uid}_${cid}`),db.doc('users/'+uid));if(!c.exists||!u.exists)fail('not-found','Club or profile missing');A.assertClubOpen(c.data());if(m.exists)return{status:m.data().status};const p=u.data(),admin=root(r)||c.data().ownerUid===uid;let referral={};if(r.data.agentUid){const a=await tx.get(db.doc(`memberships/${key(r.data.agentUid)}_${cid}`));if(!a.exists||!['agent','manager'].includes(a.data().role)||a.data().status!=='approved')fail('failed-precondition','Agent is not approved');referral={agentUid:a.data().uid,agentPct:number(a.data().agentSharePct,50,0,100)};}
 tx.set(m.ref,{...referral,uid,clubId:cid,username:p.username||'Player',playerId:p.playerId||'',...appearance(p,uid),role:admin?'club_owner':'player',status:admin?'approved':'pending',balance:0,clubProfits:0,agentProfits:0,createdAt:Date.now()});return{status:admin?'approved':'pending'};
});});
exports.pkClubCreate=onCall(opts,async r=>command(r,'club-create',async(tx,db,uid,now)=>{
 const name=String(r.data.name||'').trim();if(name.length<2||name.length>30)fail('invalid-argument','Club name must be 2–30 characters');const u=await tx.get(db.doc('users/'+uid));if(!u.exists)fail('failed-precondition','Finish profile registration');const id='club_'+crypto.createHash('sha256').update(uid+r.data.requestId).digest('hex').slice(0,18),old=await tx.get(db.doc('clubs/'+id));if(old.exists)return{id,...old.data()};const p=u.data();
 tx.set(db.doc('clubs/'+id),{name,ownerUid:uid,ownerName:p.username||'Owner',createdAt:now});tx.set(db.doc(`memberships/${uid}_${id}`),{uid,clubId:id,username:p.username||'Owner',playerId:p.playerId||'',...appearance(p,uid),role:'club_owner',status:'approved',balance:0,clubProfits:0,agentProfits:0});return{id,name,ownerUid:uid};
}));
exports.pkClubMember=onCall(opts,async r=>command(r,'club-member',async(tx,db,uid,now)=>{
 const cid=key(r.data.clubId),club=await A.clubManager(tx,db,cid,r),target=key(r.data.targetUid),ref=db.doc(`memberships/${target}_${cid}`),m=await tx.get(ref);if(!m.exists)fail('not-found','Membership missing');const op=r.data.op,p=m.data(),audit={clubId:cid,uid,targetUid:target,at:now,action:'member-'+op};
 if(op==='transfer'||op==='cashier-transfer'){
  if(op==='cashier-transfer'){
   const amount=number(r.data.amount,NaN,-10000000,10000000);
   if(p.isBot||target.startsWith('bot_')||!['approved','banned'].includes(p.status)||(amount>0&&p.status!=='approved'))fail('failed-precondition','Choose an approved player for Send Out');
   const balance=Number(p.balance)||0,bonus=cash(Math.max(0,Math.min(balance,Number(p.bonusOpen??p.bonusTotal)||0)));
   if(amount<0&&-amount>cash(Math.max(0,balance-bonus)))fail('failed-precondition','Claim Back exceeds available regular chips. Bonus and table chips cannot be claimed.');
  }
  const fundingUid=key(club.ownerUid);if(target===fundingUid)fail('invalid-argument','Choose a member other than the club treasury');const value=number(r.data.amount,NaN,-10000000,10000000);if(!value)fail('invalid-argument','Amount required');const write=await prepareLedger(db,tx,cid,[{type:'credit',uid:fundingUid,amount:-value},{type:'credit',uid:target,amount:value}],`transfer:${uid}`,now);write();Object.assign(audit,{fundingUid,amount:value});
 }else if(['ban','unban','remove','restore'].includes(op)){
  if(target===club.ownerUid || target===uid || p.isBot)fail('failed-precondition','Choose another club member');
  const removed=p.removedFromClub===true;
  if(('expectedStatus' in r.data && r.data.expectedStatus!==p.status) ||
     ('expectedRemoved' in r.data && r.data.expectedRemoved!==removed))
   fail('failed-precondition','Club access changed. Refresh and try again.');
  if(!['approved','banned'].includes(p.status) || (removed && op!=='restore') || (!removed && op==='restore'))
   fail('failed-precondition','This action is unavailable for this membership');
  const access={status:op==='ban'||op==='remove'?'banned':'approved',removedFromClub:op==='remove'};
  tx.update(ref,access);
  tx.set(db.collection('_pkAudit').doc(),audit);
  return{ok:true,...access};
 }else if(op==='details'){
  const phone=String(r.data.phone||'').trim(),notes=String(r.data.notes||'').trim();
  if(phone.length>40||notes.length>2000)fail('invalid-argument','Player details are too long');
  tx.update(ref,{phone,notes});
 }else if(op==='message'){
  const text=String(r.data.text||'').trim();if(text.length<2||text.length>300)fail('invalid-argument','Message must be 2 to 300 characters');
  const sender=await tx.get(db.doc('users/'+uid));tx.update(ref,{inbox:[...(p.inbox||[]).slice(-9),{text,from:sender.data()?.username||'Club owner',at:now}]});
 }else if(op==='photo-reset'){
  const profile=await tx.get(db.doc('users/'+target));tx.update(ref,{photo:'',avatarSeed:''});if(profile.exists)tx.update(profile.ref,{photo:'',avatarSeed:''});
 }else if(op==='agent-settings'){
  if(!['agent','manager'].includes(p.role))fail('failed-precondition','This member is not an agent or manager');
  const patch={agentCode:p.agentCode||crypto.randomBytes(4).toString('hex').toUpperCase()};
  if('share'in r.data)patch.agentSharePct=number(r.data.share,NaN,0,100);
  tx.update(ref,patch);
 }else if(['approve','reject','role'].includes(op)){
  if(target===club.ownerUid&&op!=='approve')fail('failed-precondition','Cannot change the owner');const patch={};if(op==='approve')patch.status='approved';if(op==='reject')patch.status='rejected';
  if(op==='role'){if(!['player','agent','manager'].includes(r.data.role))fail('invalid-argument','Invalid role');patch.role=r.data.role;patch.managedGames=patch.role==='manager'?['poker','rummikube','rummy','durak','ofc']:Array.isArray(r.data.managedGames)?r.data.managedGames.filter(x=>['poker','rummikube','rummy','durak','ofc'].includes(x)):[];patch.agentPct=number(r.data.agentPct,0,0,100);if(['agent','manager'].includes(patch.role)){patch.agentCode=p.agentCode||crypto.randomBytes(4).toString('hex').toUpperCase();patch.agentSharePct=patch.role==='agent'?patch.agentPct:(p.agentSharePct??(p.role==='agent'?p.agentPct:50)??50);}}
  if(Object.prototype.hasOwnProperty.call(r.data,'agentUid')){const agent=r.data.agentUid?key(r.data.agentUid):null;if(agent){if(agent===target)fail('invalid-argument','Cannot be own agent');const a=await tx.get(db.doc(`memberships/${agent}_${cid}`));if(!a.exists||a.data().status!=='approved'||!['agent','manager','club_owner'].includes(a.data().role))fail('failed-precondition','Agent is not approved');if(op==='approve')patch.agentPct=number(a.data().agentSharePct??a.data().agentPct,0,0,100);}patch.agentUid=agent;}
  tx.update(ref,patch);
 }else fail('invalid-argument','Unknown member operation');tx.set(db.collection('_pkAudit').doc(),audit);return{ok:true};
}));
exports.pkTableManage=restrictedCallable(onCall,opts,
 d => ['bot-rotation','bot-seat'].includes(d.op),async r=>command(r,'table-manage',async(tx,db,uid,now)=>{
 const ref=db.doc('tables/'+key(r.data.tableId)),snap=await tx.get(ref),op=r.data.op;
 if(!snap.exists){const closed=op==='delete'?await tx.get(db.doc('_pkClosedTables/'+ref.id)):null;if(!closed?.exists)fail('not-found','Table missing');await A.tableManager(tx,db,closed.data().clubId,r);return{ok:true,deleted:true,queued:false};}
 const t=snap.data();await A.tableManager(tx,db,t.clubId||'main',r);
 if(t.cardGameVersion===1){if(op==='delete')return require('./cardGames').__cardInternals.closeTable(tx,db,ref,t,uid,now);fail('failed-precondition','Use the card-game controls');}
 if(op==='delete'&&t.tournamentId){
  const event=await tx.get(db.doc('tournaments/'+key(t.tournamentId)));
  if(!event.exists||!['done','cancelled'].includes(event.data().status))fail('failed-precondition','Tournament tables close after the tournament finishes or is cancelled');
  return require('./pokerTableLifecycle').archiveTable(tx,db,ref,t,uid,now);
 }
 if(t.authorityVersion!==2||!t.settings?.serverEngine){
  if(op==='delete')return require('./pokerLegacyTables').archiveTable(tx,db,ref,t,uid,now);
  fail('failed-precondition','This unfinished legacy table needs an accounting review before it can be changed');
 }
 if(op==='delete'){
  if(t.tournamentId)fail('failed-precondition','Tournament tables close automatically; manage the tournament from Tournaments');
  if(t.settings.spinMode&&t.spin&&!t.spin.fundingPending&&!t.spinDone)fail('failed-precondition','The Spin must finish before its table can be deleted');
  if(!A.idle(t)){
   if(!t.closeRequested)tx.update(ref,{closeRequested:{by:uid,at:now},'gameState.__seq':(t.gameState?.__seq||0)+1});
   return{ok:true,deleted:false,queued:true};
  }
  return require('./pokerTableLifecycle').closeTable(tx,db,ref,t,uid,now);
 }
 if(t.closeRequested)fail('failed-precondition','This table is closing after the current hand');
 if(op==='bot-rotation'||op==='bot-seat'){
  if(t.type!=='poker'||t.tournamentId||t.settings.spinMode||t.archived)fail('failed-precondition','Lineup controls are for open cash tables');
  await A.activeClub(tx,db,t.clubId||'main');
  const patch={'gameState.__seq':(t.gameState?.__seq||0)+1},audit={clubId:t.clubId,tableId:ref.id,uid,at:now,requestId:r.data.requestId};
  if(op==='bot-rotation'){
   const mode=r.data.mode;
   if(!['automatic','fixed'].includes(mode))fail('invalid-argument','Unknown bot rotation mode');
   if(mode==='automatic' && cashMinimum(t.settings)>=300)fail('failed-precondition','Bot changes are manual for a minimum buy-in of 300 or more');
   if(mode==='automatic' && Object.values(t.players||{}).some(p=>p.lineupRequest))fail('failed-precondition','A bot seat change is pending');
   if(mode==='automatic' && fixedCashLineup(t.settings))resumeBustedBots(patch,t.players,now);
   patch['settings.botRotation']=mode;
   Object.assign(audit,{action:'bot-rotation-mode',mode});
  }else{
   const target=key(r.data.targetUid,'bot'),seat=t.players?.[target],action=r.data.action;
   if(!fixedCashLineup(t.settings))fail('failed-precondition','Enable Fixed lineup first');
   if(!['replace','free'].includes(action))fail('invalid-argument','Unknown seat change');
   if(!seat||seat.uid!==target||seat.isBot!==true||!seat.fundingUid||seat.leaveReq||seat.leavingAt||seat.status==='out')fail('failed-precondition','Bot no longer available');
   if(seat.lineupRequest)fail('failed-precondition','A seat change is already pending');
   if(action==='replace'){
    const sponsor=key(seat.fundingUid,'bot sponsor'),bank=await tx.get(db.doc(`memberships/${sponsor}_${t.clubId}`));
    if(!bank.exists || !Number.isFinite(bank.data().balance))fail('failed-precondition','Funding account missing');
    if(A.idle(t) && cash(bank.data().balance+seat.stack+(seat.pendingTopUp||0))<cashBotBuyIn(t.settings))fail('failed-precondition','Insufficient funds for replacement');
   }
   patch['players.'+target+'.lineupRequest']={action,id:r.data.requestId};
   patch['players.'+target+'.lineupError']=null;
   Object.assign(audit,{action:'request-bot-seat',targetUid:target,seatAction:action});
  }
  tx.update(ref,patch);tx.set(db.collection('_pkAudit').doc(),audit);
  return{ok:true,queued:op==='bot-seat'};
 }
 if(op==='mute')tx.update(ref,{chatMuted:r.data.muted===true});
 else if(op==='clear-floor')tx.update(ref,{floorCall:null});
 else if(op==='limits'||op==='settings'){
  if(t.tournamentId||t.settings.spinMode)fail('failed-precondition','Use the tournament or Spin settings to change its entry price');
  const incoming=op==='limits'?{minBuyIn:r.data.min,maxBuyIn:r.data.max}:r.data.patch;
  if(!incoming||typeof incoming!=='object'||Array.isArray(incoming)||!Object.keys(incoming).length)fail('invalid-argument','No table settings supplied');
  const allowed=['blinds','minBuyIn','maxBuyIn','rakePercent'];
  for(const k of Object.keys(incoming))if(!allowed.includes(k))fail('invalid-argument','Unsupported table setting');
  const combined={...t.settings,...t.pendingSettings?.settings,...incoming},validated=tableSettings(combined),patch={...t.pendingSettings?.settings};
  for(const k of Object.keys(incoming)){if(incoming[k]==null||incoming[k]==='')fail('invalid-argument','A numeric value is required');patch[k]=validated[k];}
  const live={...t.settings},nextHand={},idle=A.idle(t);
  for(const [key,value] of Object.entries(patch)){
   if(key==='minBuyIn'||key==='maxBuyIn'||idle)live[key]=value;
   else if(value!==live[key])nextHand[key]=value;
  }
  const seatUpdates={};
  if(fixedCashLineup(t.settings) && !fixedCashLineup(live)){
   if(Object.values(t.players||{}).some(p=>p.lineupRequest))fail('failed-precondition','A bot seat change is pending');
   resumeBustedBots(seatUpdates,t.players,now);
  }
  const queued=Object.keys(nextHand).length>0;
  tx.update(ref,{...seatUpdates,'gameState.__seq':(t.gameState?.__seq||0)+1,settings:live,settingsUpdatedAt:now,
   pendingSettings:queued?{settings:nextHand,by:uid,at:now}:null});
  tx.set(db.collection('_pkAudit').doc(),{clubId:t.clubId,tableId:ref.id,uid,at:now,action:'table-settings',patch,queued});return{ok:true,queued};
 }else if(op==='spin'){
  if(!t.settings.spinMode||t.spin||Object.keys(t.players||{}).length)fail('failed-precondition','Spin settings can only change before anyone joins');
  const entry=number(r.data.entry,NaN,.01,100000),stack=number(r.data.stack,NaN,10,10000000),sb=number(r.data.sb,NaN,.01,100000);tx.update(ref,{'settings.spinBuyIn':entry,'settings.minBuyIn':entry,'settings.maxBuyIn':entry,'settings.spinStack':stack,'settings.blinds':sb});
 }else fail('invalid-argument','Unknown table operation');return{ok:true};
}));
exports.__accessInternals={tableSettings};
exports.pkClubSettings=restrictedCallable(onCall,opts,
 d => Object.hasOwn(d.patch || {}, 'botsAuto'),async r=>command(r,'club-settings',async(tx,db,uid,now)=>{
 const cid=key(r.data.clubId),club=await A.clubManager(tx,db,cid,r);const raw=r.data.patch||{},patch={};
 for(const k of Object.keys(raw))if(!['name','logo','rakePct','closedWeeks','botsAuto'].includes(k))fail('invalid-argument','Unsupported club setting');
 if('botsAuto'in raw){if(raw.botsAuto===true)A.assertClubOpen(club);if(typeof raw.botsAuto!=='boolean')fail('invalid-argument','Invalid bot setting');patch.botsAuto=raw.botsAuto;patch.botsAutoBy=uid;patch.botsAutoAt=now;}
 if('name'in raw){patch.name=String(raw.name||'').trim();if(patch.name.length<2||patch.name.length>30)fail('invalid-argument','Club name must be 2–30 characters');}
 if('logo'in raw){const logo=raw.logo;if(logo!==null&&(typeof logo!=='string'||logo.length>80000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)))fail('invalid-argument','Invalid club logo');patch.logo=logo;}
 if('rakePct'in raw)patch.rakePct=number(raw.rakePct,NaN,0,20);
 if('closedWeeks'in raw){if(!raw.closedWeeks||Array.isArray(raw.closedWeeks)||typeof raw.closedWeeks!=='object'||JSON.stringify(raw.closedWeeks).length>100000)fail('invalid-argument','Invalid settlement report');patch.closedWeeks=raw.closedWeeks;}
 if(!Object.keys(patch).length)fail('invalid-argument','No settings supplied');tx.update(db.doc('clubs/'+cid),patch);tx.set(db.collection('_pkAudit').doc(),{clubId:cid,uid,at:now,action:'club-settings',fields:Object.keys(patch)});return{ok:true};
}));
exports.pkSettlementNote=onCall(opts,async r=>command(r,'settlement-note',async(tx,db,uid,now)=>{
 const cid=key(r.data.clubId);await A.clubManager(tx,db,cid,r);const target=key(r.data.targetUid),m=await tx.get(db.doc(`memberships/${target}_${cid}`));if(!m.exists)fail('not-found','Member missing');const note=String(r.data.note||'').trim();if(!note||note.length>120)fail('invalid-argument','A note is required');const amount=number(r.data.amount,NaN,-10000000,10000000);
 const entry={uid:target,username:m.data().username||'Player',clubId:cid,game:'adjust',profit:amount,rake:0,tableId:'',at:now,by:uid,note};tx.set(db.collection('gameLog').doc(),entry);return{ok:true,entry};
}));
