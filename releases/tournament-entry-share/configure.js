 if(r.data?.action==='enableTournamentEntryShare')return A.command(r,'tournament-entry-share',async(tx,db,uid,now)=>{
   const auth=await S.authority(tx,db,cid,r);
   if(!auth.owner)A.fail('permission-denied','Only the club owner may set this agreement.');
   const root=S.root(db,cid),ref=root.collection('state').doc('reportingPolicy');
   const snap=await tx.get(ref),policy=snap.exists?snap.data():{};
   if(policy.agentTournamentRake!=='exclude')A.fail('failed-precondition','Separate cash rake must be enabled first.');
   const {percent,startAt}=r.data;
   if(!Number.isInteger(percent)||percent<=0||percent>100||!Number.isSafeInteger(startAt)||startAt<=0||startAt>now)
     A.fail('invalid-argument','Invalid share or effective date.');
   const prior=policy.tournamentEntryShare;
   if(prior){
     if(prior.percent===percent&&prior.startAt===startAt)return {ok:true};
     A.fail('already-exists','A tournament entry agreement already exists.');
   }
   tx.update(ref,{tournamentEntryShare:{percent,startAt}});
   audit(tx,root,uid,'enableTournamentEntryShare',{percent,startAt},now);
   return {ok:true};
 });
