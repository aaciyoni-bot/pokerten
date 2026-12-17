// Render only the server's seat-specific projection. Hidden cards reach this component as "??".
function FiveTable({t,act,busy,notice,back,now}){
 const h=React.createElement, opts=t.options||{}, series=opts.bestOf===3, seats=t.players||[];
 const watching=t.observing===true&&t.seat===null;
 const me=t.seat===1?1:0, other=1-me, seated=t.seat===0||t.seat===1, votes=t.votes||[];
 const playing=t.phase==='play', waiting=t.phase==='waiting', done=t.phase==='done', between=t.phase==='round';
 const turn=playing&&seated&&t.turn===me, result=t.result, ownVote=votes[me], offer=votes[other]===true;
 const left=Math.max(0,Math.ceil((Number(t.deadline||now)-now)/1000));
 const rowHidden=row=>row===5||(opts.doubleHidden&&row===3);
 const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
 const [mute,setMute]=React.useState(!!window.__pkMuted);
 const dialog=React.useRef(null),previous=React.useRef(null);
 const who=i=>i===me&&seated?'You':seats[i]?.name||'Opponent';
 const ready=playing&&!busy&&(!t.deadline||left>0);
 const icon=name=>h('i',{className:'fa-solid fa-'+name,'aria-hidden':true});
 const sound=(...args)=>{if(typeof playSnd==='function')playSnd(...args)};
 const gameKey=t.id+'/'+t.match+'/'+t.round;
 React.useEffect(()=>{
  const old=previous.current;
  previous.current={key:gameKey,playing,turn};
  if(playing){
   if(!old?.playing||old.key!==gameKey)sound('deal',5,.065);
   else if(old.turn!==turn)sound('deal');
   if(turn&&(!old?.turn||old.key!==gameKey))sound('turn');
  }else if(old?.playing&&result){
   sound('flip',5,.103);
   const id=setTimeout(()=>sound(!watching&&(done?t.winner:result.winner)===me?'win':'handend'),740);
   return ()=>clearTimeout(id);
  }
 },[gameKey,playing,turn,done]);
 React.useEffect(()=>{if(turn&&left>0&&left<=5)sound('tick')},[turn,left]);
 React.useEffect(()=>{dialog.current?.close()},[gameKey]);
 function toggleSound(){
  const muted=!window.__pkMuted;
  window.__pkMuted=muted;
  if(typeof setSfxLevel==='function')setSfxLevel(window.__pkVolume);
  try{localStorage.setItem('pkMuted',muted?'1':'')}catch{}
  setMute(muted);
  if(!muted)sound('chip');
 }
 const button=(label,fn,style='',disabled=false,aria)=>h('button',{type:'button',className:'ft-control '+style,disabled,onClick:fn,'aria-label':aria},label);
 const top=h('header',{className:'ft-top'},
  button(h(React.Fragment,null,icon('chevron-left'),' Lobby'),back,'ft-back',busy,'Back to lobby'),
  h('div',{className:'ft-title'},h('b',{className:'ft-nameplate'},'FIVE-O'),h('small',null,(opts.jokers?'2 Jokers':'Classic')+' · '+(series?'Best of 3':'Single'))),
  h('div',{className:'ft-tools'},button(icon(mute?'volume-xmark':'volume-high'),toggleSound,'ft-icon',false,mute?'Enable sound':'Mute sound'),button(icon('circle-question'),()=>dialog.current?.showModal(),'ft-icon',false,'How to play')));
 const rules=h('dialog',{ref:dialog,className:'ft-rules','aria-label':'Five-O rules',onKeyDown:e=>{if(e.key==='Escape')e.stopPropagation()}},
  h('h2',null,'How to play Five-O'),
  h('p',null,'Each of your five columns is a separate poker hand. Tap a glowing column to place your card. Fill each column once before starting a new row.'),
  h('p',null,opts.doubleHidden?'Cards 3 and 5 in every column stay hidden from your opponent until showdown.':'The last card in every column stays hidden from your opponent until showdown.'),
  opts.jokers&&h('p',null,'Two wild jokers can complete any standard hand, up to a royal flush. Five of a kind is excluded.'),
  h('p',null,'Beat the opposing hand in more columns to win. ',series?'First to two wins takes the pot. Tied rounds are replayed.':'A draw splits the pot.',' Winning all five columns pays the same pot.'),
  h('p',null,'After 30 seconds your card goes in the first available column. Both players must agree to a rematch.'),
  button('Back to table',()=>dialog.current.close(),'ft-main'));
 function player(i){
  const p=seats[i], active=playing&&i===t.turn, sc=t.score?.[i]||0;
  if(!p)return h('div',{className:'ft-open'},icon('user-plus'),' Open seat');
  const name=seated&&i===me?'You':who(i);
  return h('div',{className:'ft-seat'+(active?' ww-turn':'')+(active&&left<=5?' ft-urgent':'')},
   h('div',{className:'ww-plaque'},
    h('div',{className:'player-pod'+(active?' active-glow':''),style:{backgroundImage:'url("'+avatarUrl({avatarSeed:p.avatarSeed||p.name||'five-seat-'+i})+'")','--turn-arc':Math.min(360,left*12)+'deg'}}),
    h('div',{className:'ft-label'},h('strong',{dir:'auto'},p.country&&h(FlagIcon,{code:p.country}),name),
     series?h('span',{className:'ft-series','aria-label':sc+' match wins'},...[0,1].map(x=>h('i',{className:sc>x?'ft-filled':'',key:x})),sc+' / 2'):
     h('b',null,result?(result.wins[i]+' won'):fmt(t.stake)+' chips')),
    active&&h('span',{className:'ft-time'},left+'s')));
 }
 function card(c,ownHidden=false){
  const suit=({s:'♠',h:'♥',d:'♦',c:'♣'})[c[1]], wild=c[0]==='X', face=c==='??'?null:{suit,val:c[0]==='T'?'10':c[0]};
  return h('div',{className:'ft-card','aria-label':wild?'Joker':!face?'Hidden card':undefined},
   wild?h('div',{className:'ft-joker'},h('span',{className:'ofc-joker-star'},'★'),h('small',{className:'ofc-joker-label'},'WILD')):
    h(PCard,{size:'lg',card:face,hidden:!face}),ownHidden&&h('span',{className:'ft-private',title:'Visible only to you'},icon('lock')));
 }
 function column(i,col){
  const mine=seated&&i===me, legal=mine&&turn&&t.legal?.includes(col);
  const tally=result?.columns[col], won=tally?.winner===i, can=legal&&ready;
  const items=[], spoken=[];
  for(let r=0;r<5;r++){
   const c=t.boards?.[i]?.cards?.[r*5+col], hidden=rowHidden(r+1);
   const target=legal&&!c&&r+1===t.row, reveal=hidden&&!mine&&!!tally;
   const label=c==='??'?'hidden':c?.startsWith('X')?'joker':c;
   if(label)spoken.push(label);
   if(!c&&!target)continue;
   items.push(h('div',{key:r+':'+(c||'slot'),className:'ft-tile'+(target?' ft-target':reveal?' ft-reveal':' ft-deal'),
    style:{'--r':r,'--delay':(reveal?col*103+(r===4&&opts.doubleHidden?65:0):r===0?col*48:0)+'ms'}},
    target?h('span',{className:'ft-drop'},icon('plus')):card(c,(mine||watching)&&hidden&&playing)));
  }
  const title=tally?.names[i], compact=({'Three of a Kind':'Trips','Four of a Kind':'Quads','Royal Flush':'Royal','Straight Flush':'Str. Flush','High Card':'High card'})[title]||title;
  return h('button',{type:'button',key:col,className:'ft-column'+(legal?' ft-legal':'')+(won?' ft-won':'')+(tally&&tally.winner===null?' ft-tied':''),
   'aria-label':(legal?'Place in column ':'Column ')+(col+1)+', '+spoken.join(' ')+(tally?', '+title+(won?', won':''):''),
   disabled:!can,onClick:()=>can&&act('place',{column:col})},
   h('div',{className:'ft-stack'},...items),
   tally&&h('span',{className:'ft-rank',title},won&&icon('check'),compact));
 }
 function board(i){
  return h('section',{key:gameKey+'-'+i,className:'ft-hand '+(i===me?'ft-home':'ft-away'),'aria-label':watching?who(i)+' board':i===me?'Your board':'Opponent board'},
   player(i),h('div',{className:'ft-columns'},...[0,1,2,3,4].map(c=>column(i,c))));
 }
 const pot=waiting?t.stake:2*t.stake;
 const brand=h('div',{className:'ft-logo'},h(WBrand));
 const pool=h('div',{className:'ft-pot'},pot>0&&h(CasinoChipStack,{amount:pot,scale:.56,unit:Math.max(1,t.stake/10),showLabel:false}),h('b',null,waiting?'Entry ':'Pot ',fmt(pot)));
 const info=result?(result.wins[me]+' – '+result.wins[other]):playing?'Row '+t.row+' / 5':'';
 const middle=h('div',{className:'ft-center'},brand,pool,info&&h('span',{className:'ft-step'},playing&&rowHidden(t.row)&&icon('lock'),info));
 const win=done?t.winner:result?.winner;
 const outcome=win==null?(done?'Split pot':'Round tied'):win===me?(done?'You win!':'Round won'):(done?'Match lost':'Round lost');
 const decision=done&&(votes.includes(false)||!!t.deadline&&left===0);
 const status=waiting?'Waiting for an opponent':playing?(turn?'Your turn':who(t.turn)+'’s turn'):outcome;
 const caption=waiting?(left+'s'):playing?(turn?'Tap a glowing column':'Waiting for a card'):(series?'Match '+t.score[me]+' – '+t.score[other]:'')+
  (between?(series?' · ':'')+'Next in '+left+'s':decision?(series?' · ':'')+'Rematch closed':ownVote?(series?' · ':'')+'Rematch sent · '+left+'s':offer?(series?' · ':'')+'Rematch? · '+left+'s':'');
 const hud=watching?h('div',{className:'ft-hud',role:'status'},
  h('strong',{dir:'auto'},playing?status:win==null?outcome:who(win)+(done?' wins':' won the round')),
  h('small',null,icon('eye'),' GOD MODE · Read only',between?' · Next in '+left+'s':''))
  :h('div',{className:'ft-hud',role:'status'},h('strong',null,status),caption&&h('small',null,caption));
 const drawn=playing&&h('div',{className:'ft-draw',key:gameKey+':'+t.version,'aria-label':watching?'Active draw':turn?'Your card':'Card back'},card(t.draw||'??'));
 const exit=()=>act('leave');
 const actions=!watching&&!between&&h('div',{className:'ft-decide'},
  (waiting||done)&&button('Leave',exit,'',busy),
  done&&!decision&&seated&&(!ownVote?button(offer?'Accept':'Rematch',()=>act('rematch',{yes:true}),'ft-main',busy):
   button('Cancel',()=>act('rematch',{yes:false}),'',busy)));
 const actionBar=h('footer',{className:'ft-dock'},drawn,hud,!playing&&actions);
 const felt=h('main',{className:'ft-room'},h('div',{className:'ft-mat','aria-hidden':true},
  h('picture',null,h('source',{media:'(min-aspect-ratio: 6/5)',srcSet:'assets/design/desktop-rail-394.webp'}),h('img',{className:'approved-poker-material',src:'assets/design/table-blue-v333.webp',alt:''})),
  h('picture',null,h('source',{media:'(min-aspect-ratio: 6/5)',srcSet:'assets/design/rail-led-landscape.svg'}),h('img',{className:'approved-poker-material poker-rail-light',src:'assets/design/rail-led-portrait.svg',alt:''}))),
  waiting?h('div',{className:'ft-wait'},player(other),h('div',{className:'ft-arrival'},brand,pool,h('span',{className:'ft-spinner'})),player(me)):
  h('div',{className:'ft-duel'},board(other),middle,board(me)),notice&&h('div',{className:'ft-notice',role:'alert'},notice));
 return h('div',{className:'ww-game poker-room ft-table','data-table-finish':'true','data-phase':t.phase,'data-observing':watching,dir:'ltr'},top,felt,actionBar,rules);
}
