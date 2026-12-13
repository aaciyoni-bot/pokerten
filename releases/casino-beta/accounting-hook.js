// Private owner reports. Never merge the isolated lifetime chip book into a poker cycle.
const casinoBooks=(()=>{
  const games={ultimate:'Ultimate Texas Hold’em',novo:'Novo Poker',russian:'Russian Poker',three:'Three Card Poker',caribbean:'Caribbean Stud',holdem:'Casino Hold’em',blackjack:'Blackjack',baccarat:'Baccarat'};
  const h=React.createElement;
  const fmt=n=>(n/100).toLocaleString('en-US',{maximumFractionDigits:2,signDisplay:'exceptZero'});
  const titles=p=>p.games.map(g=>games[g.game]+' × '+g.hands+' ('+fmt(g.netCents)+')').join(' · ');
  const check=condition=>{if(!condition)throw new Error('Invalid Casino report')};
  const amounts=r=>r&&[r.hands,r.stakeCents,r.payoutCents,r.netCents,r.houseCents].every(Number.isSafeInteger)&&
    r.hands>0&&r.stakeCents>=0&&r.payoutCents>=0&&r.payoutCents-r.stakeCents===r.netCents&&r.houseCents===-r.netCents;
  function mergePage(previous,reply,clubId){
    check(reply?.clubId===clubId&&Array.isArray(reply.players)&&reply.players.length<=100);
    const rows=new Map(previous?.rows||[]),seen=new Set(previous?.seen||[]);
    const cursor=reply.nextCursor;
    check(cursor===null||typeof cursor==='string'&&cursor.length>0&&!seen.has(cursor)&&reply.players.length>0);
    for(const p of reply.players){
      check(typeof p.uid==='string'&&p.uid&&typeof p.name==='string'&&!rows.has(p.uid)&&amounts(p)&&Array.isArray(p.games));
      check(new Set(p.games.map(g=>g.game)).size===p.games.length);
      check(p.games.every(g=>Object.hasOwn(games,g.game)&&amounts(g)));
      for(const field of ['hands','stakeCents','payoutCents','netCents'])check(p.games.reduce((n,g)=>n+g[field],0)===p[field]);
      rows.set(p.uid,p);
    }
    const net=[...rows.values()].reduce((n,p)=>n+p.netCents,0);check(Number.isSafeInteger(net));
    seen.add(cursor);
    return {rows,seen,cursor,net,complete:cursor===null};
  }
  function use(data,clubId,userId){
    const owner=data?.role==='owner'&&!!clubId&&!!userId;
    const key=owner?JSON.stringify([clubId,userId]):'';
    const [state,setState]=React.useState(null);
    const session=React.useRef(null);
    React.useEffect(()=>{
      const token={busy:false,key};session.current=token;setState(null);
      return ()=>{if(session.current===token)session.current=null};
    },[key]);
    const active=owner&&state?.token===session.current&&state?.token?.key===key?state:null;
    const book=active?.book||null;
    const load=async()=>{
      const token=session.current;
      if(!owner||!token||token.busy||token.key!==key)return;
      token.busy=true;
      const prior=book?.cursor?book:null;
      setState({token,busy:true,book:prior});
      try{
        check(global.fb?.auth?.currentUser?.uid===userId);
        const reply=await global.fb.fx('pkCasinoBetaGate',{clubId,op:'players',limit:100,...(prior?{cursor:prior.cursor}:{})});
        if(token!==session.current)return;
        check(global.fb?.auth?.currentUser?.uid===userId);
        setState({token,book:mergePage(prior,reply,clubId)});
      }catch(e){
        if(token===session.current)setState({token,error:true});
      }finally{token.busy=false}
    };
    const visible=owner&&global.fb?.auth?.currentUser?.uid===userId;
    return {owner:visible,book:visible?book:null,load,error:active?.error,busy:active?.busy};
  }
  function controls(c){
    if(!c.owner)return null;
    const b=c.book;
    return h('div',{className:'cc-casino-tools',style:{color:'#bfcbd8',display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap',marginBlock:'10px',fontSize:'13px'}},
      h('button',{type:'button',disabled:c.busy,onClick:c.load,style:{padding:'8px 12px',borderRadius:8,border:'1px solid #387d89',color:'#d5ffff',background:'#103d49',fontWeight:700}},
        c.busy?'Loading…':c.error?'Retry Casino':b?.cursor?'Load more players':b?'Refresh Casino':'Load Casino'),
      h('span',{role:'status'},c.error?'Casino report unavailable. Check owner access and Casino consent.':
        b?.complete?'Casino · all time · '+b.rows.size+' players · Player net '+fmt(b.net)+' · House net '+fmt(-b.net)+' · Separate from settlement totals':
        b?'Casino · '+b.rows.size+' players loaded · Load all players to export':'Casino · all time · Separate from poker totals'));
  }
  function row(c,uid,table){
    if(!c.owner)return null;
    const b=c.book,p=b?.rows.get(uid);
    if(!p&&!table)return null;
    const element=table?'td':'div';
    return h(element,{className:'cc-casino-cell',style:{minWidth:105,whiteSpace:'normal',verticalAlign:'top'}},
      p?h('details',null,h('summary',{style:{cursor:'pointer',fontWeight:700}},table?fmt(p.netCents):'Casino · all time · '+fmt(p.netCents)),
        p.games.map(g=>h('span',{key:g.game,style:{display:'block',minWidth:140,fontSize:'0.8em',lineHeight:1.5,fontWeight:500}},games[g.game]+' × '+g.hands+' · '+fmt(g.netCents)))):
       b?.complete?'—':'…');
  }
  function extra(c,rows,split,selected){
    if(!c.owner||!c.book||selected)return null;
    const listed=new Set(rows.map(p=>p.id));
    return [...c.book.rows.values()].filter(p=>!listed.has(p.uid)).map(p=>h('tr',{key:'casino:'+p.uid},
      h('th',{scope:'row'},h('bdi',null,p.name)),split&&h('td',{colSpan:4},'—'),row(c,p.uid,true),h('td',null,'—'),h('td',null,'—')));
  }
  function enrich(report,c){
    if(!c?.owner||!c.book?.complete)return report;
    const b=c.book;
    const sheets=report.sheets.map(sheet=>{
      if(sheet.name==='Agents')return sheet;
      const id=sheet.columns.findIndex(col=>col.key==='id'),name=sheet.columns.findIndex(col=>col.key==='name');
      if(id<0||name<0)return sheet;
      const all=sheet.name==='Players';
      const original=sheet.rows.slice();
      if(all){
        const ids=new Set(original.map(r=>r[id]));
        for(const p of b.rows.values())if(!ids.has(p.uid)){
          const r=sheet.columns.map(()=>null);r[id]=p.uid;r[name]=p.name;original.push(r);
        }
      }
      const at=name+1;
      const add=(r,net,description)=>[...r.slice(0,at),net,description,...r.slice(at)];
      const columns=add(sheet.columns,{key:'casinoNet',label:'CASINO · all time',width:21,money:true},{key:'casinoGames',label:'Casino games · hands (net)',width:46});
      const repeated=new Set(),listed=new Set();
      if(sheet.name==='By agent')original.forEach((r,i)=>{
        if(sheet.rowKinds?.[i]||!r[id])return;
        if(listed.has(r[id]))repeated.add(r[id]);
        listed.add(r[id]);
      });
      const rows=original.map((r,i)=>{
        if(sheet.rowKinds?.[i])return add(r,null,null);
        const p=b.rows.get(r[id]);
        if(p&&repeated.has(r[id]))return add(r,null,'See Players for the combined Casino result');
        return add(r,p?p.netCents/100:null,p?titles(p):null);
      });
      const totals=sheet.totals?add(sheet.totals,all?b.net/100:null,null):null;
      const notes=sheet.notes.slice();notes[3]+=' Casino is separate: lifetime player net at the source club, not part of poker cycle totals, agent commission or payments.';
      return {...sheet,rows,columns,totals,notes};
    });
    return {...report,sheets};
  }
  // Only the complete owner workbook gets an additional, filterable game
  // ledger. Never attach club-wide data to a single filtered sheet.
  function fullWorkbook(report,c){
    if(!c?.owner||!c.book?.complete)return report;
    const enriched=enrich(report,c);
    const base=report.sheets.find(s=>s.name==='Players');
    if(!base||!c.book.rows.size)return enriched;
    const used=new Set(report.sheets.map(s=>s.name.toLowerCase()));
    let name='Casino games';
    for(let k=2;used.has(name.toLowerCase());k++)name='Casino games '+k;
    const columns=[
      ['name','Player',26],['game','Casino game',30],['hands','Hands',14],
      ['stake','Wagered',18,true],['payout','Paid out',18,true],
      ['net','Player net',18,true],['house','House net',18,true],['id','Player ID',35]
    ].map(([key,label,width,money=false])=>({key,label,width,money}));
    const notes=['POKERTEN — Casino games','All time since tracking started · Not limited to poker cycle dates',
      String(base.notes[2]||'').split('   |   As of:')[0],
      'One row per player and game. Hands count player participations. Paid out includes returned stakes. Casino chips are separate from poker balances, agent commissions and settlement.'];
    let hands=0,stake=0,paid=0;
    const rows=[];
    for(const p of c.book.rows.values())for(const g of p.games){
      hands+=g.hands;stake+=g.stakeCents;paid+=g.payoutCents;
      rows.push([p.name,games[g.game],g.hands,g.stakeCents/100,g.payoutCents/100,g.netCents/100,g.houseCents/100,p.uid]);
    }
    check([hands,stake,paid].every(Number.isSafeInteger)&&paid-stake===c.book.net);
    const totals=['Total',null,hands,stake/100,paid/100,c.book.net/100,-c.book.net/100,null];
    return {...enriched,sheets:[...enriched.sheets,{name,columns,notes,rows,totals}]};
  }
  return {use,controls,row,extra,enrich,fullWorkbook,mergePage,fmt};
})();
