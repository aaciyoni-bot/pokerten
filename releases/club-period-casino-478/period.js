  function usePeriod(data,clubId,userId,period){
    const owner=data.role==='owner'&&global.fb?.auth?.currentUser?.uid===userId;
    const [state,set]=React.useState(null),[retry,again]=React.useState(0);
    const {fromAt,toAt}=period||{};
    React.useEffect(()=>{
      if(!owner||!period)return;
      let live=true;
      const valid=()=>live&&global.fb?.auth?.currentUser?.uid===userId;
      async function collect(){
        set({data,busy:true});
        try{
          let cursor=null;
          const rows=new Map(),seen=new Set();
          let net=0;
          do{
            if(!valid())return;
            const reply=await global.fb.fx('pkCasinoBetaGate',{clubId,op:'periodPlayers',fromAt,toAt,cursor});
            if(!valid())return;
            check(reply?.fromAt===fromAt&&reply.toAt===toAt&&reply.clubId===clubId&&Array.isArray(reply.players));
            cursor=reply.nextCursor;
            check(cursor===null||typeof cursor==='string'&&cursor.length>0&&!seen.has(cursor));
            seen.add(cursor);
            for(const p of reply.players){
              check(p.name&&typeof p.uid==='string'&&p.uid&&amounts(p)&&Array.isArray(p.games));
              const keys=['hands','stakeCents','payoutCents','netCents','houseCents'];
              check(p.games.every(g=>Object.hasOwn(games,g.game)&&amounts(g)));
              check(keys.every(k=>p.games.reduce((n,v)=>n+v[k],0)===p[k]));
              const old=rows.get(p.uid)||{name:p.name,uid:p.uid,games:[]};
              function accumulate(dst,v){
                for(const k of keys){dst[k]=(dst[k]||0)+v[k];check(Number.isSafeInteger(dst[k]))}
              }
              accumulate(old,p);
              for(const g of p.games){
                let match=old.games.find(v=>v.game===g.game);
                if(!match){match={game:g.game};old.games.push(match)}
                accumulate(match,g)
              }
              rows.set(p.uid,old);net+=p.netCents;check(Number.isSafeInteger(net));
            }
          }while(cursor);
          if(valid())set({data,book:{complete:true,rows,net}})
        }catch{if(valid())set({data,error:true})}
      }
      collect();return()=>{live=false}
    },[owner,clubId,userId,data,fromAt,toAt,retry]);
    const active=owner&&state?.data===data?state:null;
    return {owner,period:true,book:active?.book,error:active?.error,busy:owner&&(!active||active.busy),load:()=>again(n=>n+1)}
  }
