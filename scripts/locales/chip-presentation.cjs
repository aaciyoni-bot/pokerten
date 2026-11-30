'use strict';

// Show more layers as the wager grows. Each layer carries part of the amount
// in whole cents. At the visual limit, use higher values within the same rack.
function pokerChipValues(amount, smallBlind = 1) {
  const cents = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return [];
  const base = Math.max(1, Math.min(100, Math.round((Number(smallBlind) || 1) * 100)));
  const count = Math.min(32, cents, Math.ceil(cents / base), Math.ceil(4 * Math.log2(1 + cents / (4 * base))));
  const denominations = [];
  for (let power = 1; power <= cents; power *= 10) {
    for (const face of [1,2,2.5,5]) {
      const value = face * power;
      if (Number.isSafeInteger(value) && value <= cents) denominations.push(value);
    }
  }
  const chips = [];
  let left = cents;
  for (let slots=count; slots>0; slots--) {
    const reserve = Math.max(1, Math.min(base, Math.floor(left / slots)));
    // Keep medium denominations in circulation instead of spending nearly
    // everything on one disc and filling the remaining piles with ones.
    const weight = 0.8 + 2.6 * (slots / count) ** 2;
    const available = Math.min(left - (slots - 1) * reserve, Math.ceil(weight * left / slots));
    let index = denominations.length - 1;
    while (index > 0 && denominations[index] > available) index--;
    const value = slots === 1 ? left : denominations[index];
    chips.push(value);
    left -= value;
  }
  return chips;
}

function pokerChipColor(cents) {
  if (cents < 100) return '#079a94';
  if (cents < 200) return '#2675cb';
  if (cents < 500) return '#508ac4';
  if (cents < 1000) return '#bf3842';
  if (cents < 2500) return '#d25d25';
  if (cents < 5000) return '#1f965f';
  if (cents < 10000) return '#c04c8c';
  if (cents < 50000) return '#494fa8';
  if (cents < 100000) return '#8c49af';
  return '#bc8828';
}

function CasinoChipStack({amount, scale=1, showLabel=true, unit=1}) {
  const values = pokerChipValues(amount, unit);
  if (!values.length) return null;
  const columns = Math.ceil(values.length / 8), height = Math.ceil(values.length / columns);
  const diameter = 10 + scale * 13, step = diameter * .12, stride = diameter * .68;
  const piles = [];
  for (let n=0; n<columns; n++) {
    const start = Math.floor(n * values.length / columns), end = Math.floor((n+1) * values.length / columns);
    const discs = values.slice(start,end).reverse();
    piles.push(React.createElement('span',{key:n,className:'pt-chip-column',style:{left:n*stride,bottom:n%2*1.5}},
      discs.map((value,i)=>React.createElement('i',{key:i,className:'casino-chip pt-chip-disc','data-chip-cents':value,
        style:{'--disc-color':pokerChipColor(value),'--disc-angle':(n*19+i*31)%60+'deg','--chip-lift':i*step+'px'}}))));
  }
  return React.createElement('span',{className:'pt-chip-stack',dir:'ltr'},
    React.createElement('span',{className:'pt-chip-rack','aria-hidden':true,'data-chip-count':values.length,
      style:{'--disc-size':diameter+'px',width:diameter+(columns-1)*stride,height:diameter*.64+(height-1)*step+(columns>1?2:0)}},piles),
    showLabel && React.createElement('span',{className:'pt-chip-sum'},formatShort(amount)));
}

// All positions are viewport pixels until conversion to the table's local space.
function pokerPayoutPoints(table, marker, seat) {
  const rect = node=>node?.getBoundingClientRect();
  const field=rect(table), pot=rect(table.querySelector('.poker-total-pot'));
  const plaque=rect(seat?.querySelector('.poker-seat-plaque')), avatar=rect(seat?.querySelector('.player-pod'));
  const rack=rect(marker?.querySelector('.pt-chip-rack')), label=rect(marker);
  if (!field.width || !field.height || !pot?.width || !avatar?.width || !plaque?.width || !rack?.width || !label?.width) return null;
  const halfW=label.width/2, halfH=label.height/2, gap=4;
  // Land the chips at the portrait, with the amount extending alongside them.
  const rightSeat=avatar.left+avatar.width/2 > field.left+field.width/2;
  marker.style.flexDirection=rightSeat ? 'row-reverse' : 'row';
  const chipOffset=(rightSeat ? -1 : 1)*(label.width-rack.width)/2;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const ax=avatar.left+avatar.width/2, ay=avatar.top+avatar.height/2;
  const start={x:pot.left+pot.width/2+chipOffset,y:pot.top+pot.height/2};
  const destinations=[
    [ax+chipOffset,plaque.bottom+halfH+gap],[ax+chipOffset,plaque.top-halfH-gap],
    [ax+chipOffset-16,plaque.bottom+halfH+gap],[ax+chipOffset+16,plaque.bottom+halfH+gap],
    [ax+chipOffset-16,plaque.top-halfH-gap],[ax+chipOffset+16,plaque.top-halfH-gap],
    [plaque.left-halfW-gap,ay],[plaque.right+halfW+gap,ay]
  ];
  const room=table.closest('.poker-room');
  const obstacles=[...room.querySelectorAll('.poker-seat-plaque,.poker-hole-cards > span,.poker-board,.poker-total-pot,.poker-hand-status,.poker-bet,.poker-action-dock,.poker-table-tools button')]
    .map(rect).filter(r=>r.width && r.height);
  let best=null;
  for (const [cx,cy] of destinations) {
    const x=clamp(cx,field.left+halfW+2,field.right-halfW-2), y=clamp(cy,field.top+halfH+2,field.bottom-halfH-2);
    let overlap=0;
    for (const o of obstacles) overlap+=Math.max(0,Math.min(o.right,x+halfW)-Math.max(o.left,x-halfW))*Math.max(0,Math.min(o.bottom,y+halfH)-Math.max(o.top,y-halfH));
    // A wide nameplate can stretch almost to mid-table on a small phone.
    // Never prefer its far edge over an arrival next to the actual portrait.
    const distance=Math.hypot(x-chipOffset-ax,y-ay);
    const outside=Math.max(0,distance-Math.max(48,avatar.width*1.45));
    const score=outside*100000 + overlap*50 + distance;
    if (!best || score<best.score) best={x,y,score};
  }
  const pct=(x,y)=>({left:(x-field.left)*100/field.width+'%',top:(y-field.top)*100/field.height+'%'});
  return {from:pct(start.x,start.y),to:pct(best.x,best.y)};
}

function usePayoutPoints(ref,uid,fallback) {
  const [points,setPoints]=React.useState({from:{left:'50%',top:'45%'},to:fallback});
  React.useLayoutEffect(()=>{
    const table=ref.current?.closest('.poker-table');
    if (!table) return;
    const measure=()=>{
      const seat=[...table.querySelectorAll('.poker-seat[data-player-uid]')].find(el=>el.dataset.playerUid===uid);
      const next=pokerPayoutPoints(table,ref.current?.querySelector('.poker-award-marker'),seat);
      if (next) setPoints(old=>old.from.left===next.from.left && old.from.top===next.from.top && old.to.left===next.to.left && old.to.top===next.to.top ? old : next);
    };
    // Parent seat/board layout finishes before this frame and before the flight.
    const frame=requestAnimationFrame(measure);
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
    observer?.observe(table);
    return ()=>{cancelAnimationFrame(frame);observer?.disconnect();};
  },[uid]);
  return points;
}

function ChipTransfer({fx,unit}) {
  const ref=React.useRef(null);
  React.useEffect(()=>{
    if (!fx.sound) return;
    const timer=setTimeout(()=>playSnd('tile'),660);
    return ()=>clearTimeout(timer);
  },[fx]);
  React.useLayoutEffect(()=>{
    const node=ref.current,table=node?.closest('.poker-table');
    if (!table) return;
    const seat=[...table.querySelectorAll('.poker-seat[data-player-uid]')].find(e=>e.dataset.playerUid===fx.uid);
    const pot=table.querySelector('.poker-collected-pot .pt-chip-rack') || table.querySelector('.poker-total-pot');
    const start=fx.collect ? fx.from : pokerVisualPoint(table,seat?.querySelector('.player-pod'),fx.from);
    const end=fx.collect ? pokerVisualPoint(table,pot,{left:'50%',top:'45%'}) : fx.to;
    node.style.setProperty('--chip-from-x',start.left);
    node.style.setProperty('--chip-from-y',start.top);
    // Transform the table-sized layer; percentages resolve against the felt,
    // independently of the number of chip columns in the moving packet.
    const dx='calc('+end.left+' - '+start.left+')', dy='calc('+end.top+' - '+start.top+')';
    node.style.setProperty('--chip-dx',dx);
    node.style.setProperty('--chip-dy',dy);
    if (typeof node.animate==='function') {
      const motion=node.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+','+dy+')'}],
        {duration:660,easing:'cubic-bezier(.32,.05,.45,.98)',fill:'both'});
      return ()=>motion.cancel();
    }
    node.dataset.cssTravel='true';
  },[fx]);
  return React.createElement('div',{ref,className:'pt-chip-transfer','data-direction':fx.collect?'collect':'bet','aria-hidden':true},
    React.createElement('div',{className:'pt-chip-packet'},React.createElement(CasinoChipStack,{amount:fx.amount,unit,scale:.68,showLabel:false})));
}

function applyChipPresentation(html, version) {
  if (html.includes('function pokerChipValues(')) return html;
  function replace(a,b){
    if (html.split(a).length!==2) throw Error('Chip presentation template changed: '+a.slice(0,65));
    html=html.replace(a,()=>b);
  }
  function section(a,b,replacement){
    const i=html.indexOf(a),j=html.indexOf(b,i+1);
    if (i<0 || j<=i || html.indexOf(a,i+1)>=0) throw Error('Chip section changed: '+a.slice(0,65));
    html=html.slice(0,i)+replacement+html.slice(j);
  }
  section('const CasinoChipStack = (','const MISSIONS =', [pokerChipValues,pokerChipColor,CasinoChipStack,pokerPayoutPoints,usePayoutPoints,ChipTransfer].map(f=>f.toString()).join('\n')+'\n');
  replace('function AnimatedPotAward({award, to, land, sound, flightMs})','function AnimatedPotAward({award, to, land, sound, flightMs, unit})');
  replace("usePokerFlightPoints(flight, {left:'50%',top:'45%'}, to, {fromPot:true,toUid:award.uid,besideSeat:true})","usePayoutPoints(flight, award.uid, to)");
  replace("React.createElement('i', {className:'poker-award-chips'}, React.createElement('i'), React.createElement('i'), React.createElement('i'))",
    "React.createElement(CasinoChipStack,{amount:award.amount,unit,scale:1,showLabel:false})");
  replace('award, flightMs:resultPresentation.flightMs, to:seatPos(ix)','award, unit:chipUnit, flightMs:resultPresentation.flightMs, to:seatPos(ix)');
  replace("(gs.pots || []).map((pot,i)=>React.createElement(CasinoChipStack,{key:i,amount:pot.amount,scale:.7,showLabel:false,unit:chipUnit}))",
    "React.createElement(CasinoChipStack,{amount:totalPot,scale:.78,showLabel:false,unit:chipUnit})");
  replace('pokerVisualPoint(field, element, entry.pos)','pokerVisualPoint(field, element.querySelector(\'.pt-chip-rack\') || element, entry.pos)');
  section('    const L = betLayoutRef.current;\n    const fx = [];','  const srvEngine =',`    const L=betLayoutRef.current, game=tableState?.gameState;
    const scope=game && JSON.stringify([tableDocId, game.handN, tableState?.handCount]);
    const same=scope && L.scope===scope;
    const street=game?.phase, pot=(game?.pots || []).reduce((sum,p)=>sum+p.amount,0);
    const fx=[];
    if (same && !headless && document.visibilityState!=='hidden' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      for (const [uid,was] of Object.entries(L.prev)) {
        const bet=L.now[uid];
        if (!bet) continue;
        if (street===L.street && bet.bet>was.bet)
          fx.push({uid,scope,id:++L.seq,from:was.pos,to:bet.pos,amount:round2(bet.bet-was.bet)});
        if (street!==L.street && pot>L.pot && was.bet>0 && street!=='waiting' && street!=='showdown')
          fx.push({uid,scope,id:++L.seq,collect:true,from:was.pos,amount:was.bet});
      }
    }
    L.prev=L.now; L.scope=scope; L.street=street; L.pot=pot;
    if (fx.length) {
      const firstCollection=fx.find(f=>f.collect);
      if (firstCollection) firstCollection.sound=true;
      setBetFx(old=>[...old,...fx]);
      const ids=new Set(fx.map(f=>f.id));
      setTimeout(()=>setBetFx(old=>old.filter(f=>!ids.has(f.id))),850);
    }
  });
`);
  section('!gs.activeTurnUid && betFx.map((fx, fxi) => React.createElement(BetCollect, {', 'canTrackAward ? visibleAwards.map',
    "betFx.filter(fx=>fx.scope===JSON.stringify([tableDocId,gs.handN,tableState?.handCount]) && !reducedResultMotion && gs.phase!=='showdown').map(fx=>React.createElement(ChipTransfer,{key:fx.id,fx,unit:chipUnit})), ");
  replace('</head>','<link rel="stylesheet" href="assets/css/poker-chip-stacks.css?v='+version+'"></head>');
  return html;
}
module.exports={applyChipPresentation,pokerChipValues,pokerChipColor};
