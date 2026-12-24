// Club Wallet only. The selected dates are a read-only personal view.
function walletPeriodDay(epoch) {
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(epoch)).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
function walletPeriodBounds(from,to,today) {
  if (!from || !to || from>to || to>today) return null;
  const fromAt=playerHistoryDayStart(from),toAt=playerHistoryDayStart(to,true);
  return Number.isFinite(fromAt)&&Number.isFinite(toAt)&&fromAt<toAt?{fromAt,toAt}:null;
}
function walletPeriodReport(reply,uid,range) {
  if (reply?.readOnly!==true || reply.dateRange?.fromAt!==range.fromAt || reply.dateRange?.toAt!==range.toAt || reply.needsPeriodStart) throw Error('Unverified range');
  if (!Array.isArray(reply.legacyReport?.players)) throw Error('Missing results');
  const rows=reply.legacyReport.players.filter(p=>p.uid===uid);
  if (rows.length!==1 || !Number.isSafeInteger(rows[0].result)) throw Error('Missing personal result');
  return rows[0].result;
}
async function walletPeriodOwnHistory(call,clubId,uid,range,valid,now) {
  let cursor=null,cents=0;
  const ids=new Set(),seen=new Set();
  do {
    if (!valid()) throw Error('Wallet changed');
    const p=await call('pkGameHistory',{clubId,targetUid:uid,...(cursor?{cursor}:{})},'wallet-period:'+clubId+':'+uid);
    if (!valid() || !Array.isArray(p?.records) || !(p.nextCursor===null||typeof p.nextCursor==='string'&&p.nextCursor&&!seen.has(p.nextCursor))) throw Error('Incomplete personal history');
    for (const row of p.records) {
      if (!row || typeof row.id!=='string' || !row.id || ids.has(row.id) || row.uid!==uid || row.clubId!==clubId || !Number.isFinite(row.at)) throw Error('Unverified personal history');
      ids.add(row.id);
      if (row.at<range.fromAt || row.at>=range.toAt || row.at>now || row.rakeSource==='bot') continue;
      if (!Number.isFinite(row.profit)) throw Error('Missing recorded result');
      cents+=Math.round(row.profit*100);
      if (!Number.isSafeInteger(cents)) throw Error('Invalid result');
    }
    cursor=p.nextCursor; if(cursor)seen.add(cursor);
  } while(cursor);
  return cents;
}
function WalletPeriod534({user,clubId}) {
  const h=React.createElement, uid=user.uid, storageKey='pt.wallet.period.v1:'+encodeURIComponent(clubId)+':'+encodeURIComponent(uid);
  const today=walletPeriodDay(Date.now());
  const [selected,setSelected]=useState(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
      if(saved&&walletPeriodBounds(saved.from,saved.to,today))return {from:saved.from,to:saved.to};
    }catch{}
    const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-6);
    return {from:d.toISOString().slice(0,10),to:today};
  });
  const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const mounted=useRef(true),inFlight=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const valid=()=>mounted.current&&window.fb?.auth?.currentUser?.uid===uid&&CLUB_ID===clubId;
  const range=walletPeriodBounds(selected.from,selected.to,today);
  const change=(key,value)=>{setSelected(prev=>({...prev,[key]:value}));setResult(null);setError('');};
  const request=async e=>{
    e.preventDefault();if(!range||inFlight.current||!valid())return;
    inFlight.current=true;setBusy(true);setError('');setResult(null);
    try{
      let value;
      const call=(name,args,scope)=>window.PokerAuthUI.withTimeout(pokerCommand(name,args,scope),30000);
      if(canOpenBackoffice(user)){
        // Staff settlement reports may not contain their own row; always use their own history.
        value=await walletPeriodOwnHistory(call,clubId,uid,range,valid,Date.now());
      }else{
        const reply=await call('pkSettlementReport',{clubId,...range},'wallet-period:'+clubId+':'+uid);
        value=walletPeriodReport(reply,uid,range);
      }
      if(!valid())return;
      setResult({value,from:selected.from,to:selected.to});
      try{localStorage.setItem(storageKey,JSON.stringify(selected));}catch{}
    }catch{if(valid())setError('Your results could not be loaded. Please try again.');}
    finally{inFlight.current=false;if(valid())setBusy(false);}
  };
  const inputStyle={display:'block',boxSizing:'border-box',width:'100%',minWidth:0,minHeight:44,padding:'8px',borderRadius:9,border:'1px solid #536174',background:'#0b1422',color:'#f8fafc',fontSize:16,colorScheme:'dark'};
  return h('section',{className:'glass-panel p-4 sm:p-5 rounded-2xl mb-5','aria-label':'Personal results by date',style:{minWidth:0}},
    h('h2',{className:'text-lg font-bold text-white mb-3'},'My results by date'),
    h('form',{onSubmit:request,style:{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10,alignItems:'end'}},
      h('label',{style:{minWidth:0}},'From date',h('input',{type:'date',required:true,max:today,value:selected.from,disabled:busy,onChange:e=>change('from',e.target.value),style:inputStyle})),
      h('label',{style:{minWidth:0}},'To date',h('input',{type:'date',required:true,min:selected.from||undefined,max:today,value:selected.to,disabled:busy,onChange:e=>change('to',e.target.value),style:inputStyle})),
      h('button',{type:'submit',className:'btn-gold rounded-xl px-4 py-3',disabled:busy||!range,style:{gridColumn:'1 / -1',minHeight:44}},busy?'Loading results…':'Show results')),
    !range&&h('p',{role:'alert',className:'text-rose-300 mt-2'},'Choose a valid date range.'),
    error&&h('p',{role:'alert',className:'text-rose-300 mt-2'},error),
    result&&h('div',{className:'mt-4 p-3 rounded-xl',style:{background:'#101e2c'},'aria-live':'polite'},
      h('span',null,'Recorded net result'),h('strong',{dir:'ltr',style:{display:'block',fontSize:28,color:result.value>0?'#86efac':result.value<0?'#fda4af':'#f8fafc'}},(result.value>0?'+':'')+formatMoney(result.value/100)),
      h('small',{dir:'ltr'},result.from+' – '+result.to)),
    h('p',{className:'text-slate-400 text-sm mt-3'},'Both dates included (club time). Recorded sessions only; casino activity may be reported separately. Your current chip balance and settlement cycle do not change.'));
}
