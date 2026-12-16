function WorldClubFelt({t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id}){
 const h=React.createElement,desktopTable=useDesktopPokerTable(),onIPhone=/iPhone/i.test(navigator.userAgent);
 const tableVisualRef=React.useRef(null),attachTable=tableVisualRef,betLayoutRef=React.useRef({}),noRedealRef=React.useRef({hold:false});
 React.useLayoutEffect(()=>{positionPokerCommunity(tableVisualRef.current)});
 React.useLayoutEffect(()=>{const el=tableVisualRef.current,ro=new ResizeObserver(()=>positionPokerCommunity(el));ro.observe(el);return()=>ro.disconnect()},[]);
 const [menu,more]=React.useState(false),[peek,setPeek]=React.useState(null),[pickerOpen,setRaiseOpen]=React.useState(false),[raiseAmt,setRaiseAmt]=React.useState(0);
 React.useEffect(()=>{setRaiseOpen(false);setPeek(null)},[t.version]);
 const user={...profile,uid},isSeated=true,railSeated=true,BB=2*sb,chipUnit=+sb;
 const tableVariant=variant==='NLH'?'NLH':'Omaha '+variant.slice(-1),tableStakes=sb+' / '+BB,tableClubName='POKERTEN WORLD',feltTitle=tour?'WORLD MTT':tableVariant,skin={felt:'blue'},setts={baseGameType:tableVariant,maxPlayers:cap,blinds:+sb};
 const tableState={tournament:tour?{}:null,tournamentId:tour?'world':null};
 const card=c=>({val:String(({11:'J',12:'Q',13:'K',14:'A'})[c.r]||c.r),suit:c.s}),cid=c=>c.val+c.suit;
 const idle=t.phase==='idle',finished=idle&&t.seats.some(p=>p.won>0);
 const list=t.seats.map(p=>({...p,...(p.me?profile:{}),uid:p.me?uid:'world-seat-'+p.index,seatIndex:p.index,name:p.me?'You':p.automated?p.alias+' · BOT':'Seat '+(p.index+1),avatarSeed:p.me?profile?.avatarSeed:'world-seat-'+p.index,status:p.fold?'folded':p.waiting?'waiting':'active',bet:idle?0:p.bet,cards:(p.cards||[]).filter(Boolean).map(card),cardCount:p.waiting||p.fold&&!p.me?0:p.me?p.cards.length:variant==='NLH'?2:Number(variant.slice(-1)),actionText:p.ready?'READY':p.waiting?'Waiting':p.label||''})).sort((a,b)=>a.seatIndex-b.seatIndex);
 const me=list.find(p=>p.uid===uid),players=Object.fromEntries(list.map(p=>[p.uid,p])),playersCount=list.length,N=Math.max(2,list.length),displayList=list.slice(list.indexOf(me)).concat(list.slice(0,list.indexOf(me)));
 const myPlayer=me,myPrivCards=me.cards,myCards=me.cards,actionPlayer=me,turnLimit=25,handOrder=localStorage.getItem('pkHandOrder')||'rank',plo7Layout=localStorage.getItem('pkPlo7Layout')==='rows'?'rows':'fan';
 const o=t.options,inBetting=!idle,totalPot=idle?0:t.pot,resultPot=finished?t.pot:0,collectedPot=Math.max(0,totalPot-list.reduce((v,p)=>v+p.bet,0)),potPaid=idle,tournamentChips=tour;
 const gs={currentGameType:tableVariant,phase:idle?finished?'showdown':'waiting':t.phase.toLowerCase(),activeTurnUid:list.find(p=>p.index===t.turn)?.uid,dealerUid:list.find(p=>p.index===t.button)?.uid,board:t.board.map(card),turnStartedAt:Date.now()+t.deadline-now-25000,lastAwards:list.filter(p=>p.won>0).map(p=>({uid:p.uid,amount:p.won})),highestBet:Math.max(...list.map(p=>p.bet)),minRaise:BB};
 const handKey=String(t.button)+'-'+JSON.stringify(myCards),srvEngine=true,tableOnBreak=false,tournamentEnded=false,visibleAwards=[],awardGame=gs,canTrackAward=true,resultPresentation={animated:false,winnerReady:true},realEq={},noteColors={},seatNotes={},winHL=null,rabbit=[],heroHandStatus=null;
 const ch={bubbles:{},gifts:[]},seatActions=new Map(list.filter(p=>!idle&&p.label).map(p=>[p.uid,{action:p.label.toLowerCase(),street:gs.phase}])),bettingLabel=d=>d.action.toUpperCase();
 const godView=false,godFutureVisible=false,godFinalLeaders={uids:[],score:0},eligibleBot=null,discHide=null;
 const presets=[100,2/3*100,50,1/3*100].map(value=>({value,unit:'pot'})),myMaxBet=o?.max,actionBot=null,dockBusy=busy,toCallMe=o?.call||0;
 const dockAct=(a,n)=>{if(a==='raise'&&(!o.canRaise||n<o.min||n>o.max))return;move(a,n)};
 function actions(){/*CONTROLS*/}
 function field(){/*FELT*/}
 const btn=(label,fn,disabled=false)=>h('button',{disabled:busy||disabled,onClick:fn,type:'button'},label);
 const leaveDisabled=!idle&&!me.waiting;
 const msg=notice||(o?'Your turn · '+Math.max(0,Math.ceil((t.deadline-now)/1000))+'s':!idle?'Waiting for '+(list.find(p=>p.index===t.turn)?.name||'players'):tour?'Next tournament hand…':!me.stack?'Leave to buy in again':me.ready?'Waiting for another ready player':finished?'Hand complete':'Two ready players start a hand');
 return h('div',{className:'poker-room h-full w-full flex flex-col bg-slate-950 font-sans overflow-hidden select-none relative is-seated world-club','data-table-finish':'true','data-tournament-table':tour?'true':undefined,'data-desktop-client':desktopTable?'true':undefined,'data-iphone':onIPhone?'true':undefined,dir:'ltr'},
 h('div',{className:'ww-top'},h('button',{'aria-label':'Table menu',onClick:()=>more(!menu)}),h('b',null,tableVariant+' · '+tableStakes),h('strong',null,'WORLD')),
 menu&&h('div',{className:'ww-menu'},btn('Back to lobby',()=>send('lobby')),!tour&&btn('Leave table',exit,leaveDisabled),btn('Close',()=>more(false))),
 peek&&h('div',{className:'ww-menu'},btn(peek.name+' · '+formatShort(players[peek.uid]?.stack)+' · Close',()=>setPeek(null))),
 field(),
 h('div',{className:'poker-action-dock'},
 h('div',{className:'poker-action-buttons'},o?actions():h('div',{className:'world-between'},btn('Lobby',()=>send('lobby')),!tour&&btn('Leave table',exit,leaveDisabled),!tour&&idle&&btn(me.ready?'Ready ✓':finished?'Next hand':'Ready',()=>move('ready'),me.ready||!me.stack))),
 h('div',{className:'poker-action-meta',style:{textAlign:'center',fontSize:13,color:'#d4eaff'}},msg)))
}
