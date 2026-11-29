'use strict';

// The desktop and native shells share the same table UI but build separately.
// Decorate the shared card and seat templates without changing table state.
function applyCardPresentation(source) {
  if (source.includes('data-printed-face')) return source;
  function replaceOne(before, after) {
    if (source.split(before).length !== 2) throw Error('Poker presentation template changed: '+before.slice(0,50));
    source = source.replace(before, () => after);
  }
  replaceOne('poker-table-finish.css?v=1','poker-table-finish.css?v=8');
  replaceOne("src:desktopTable?'assets/design/desktop-rail-394.webp':'assets/design/table-blue-v333.webp'",
    "src:desktopTable?'assets/design/rail-led-landscape.svg':'assets/design/rail-led-portrait.svg'");
  const iphone = "'data-iphone': onIPhone ? 'true' : undefined,";
  replaceOne(iphone, iphone + "\n    'data-iphone-home': onIPhone && !window.__POKERTEN_NATIVE__ && (navigator.standalone === true || isInstalledAppDisplay()) || undefined,");
  const toolbar = "document.body), isSeated && gs.phase === 'showdown' && (srvEngine ? myPrivCards";
  const startShow = source.indexOf(toolbar);
  const endShow = source.indexOf(')), canShowBuyIn && setts.spinMode', startShow);
  if (startShow < 0 || endShow < 0) throw Error('Show-hand toolbar changed');
  source = source.slice(0,startShow) + 'document.body)' + source.slice(endShow+1);
  const award = 'function AnimatedPotAward(';
  replaceOne(award, showdownHand.toString() + '\n' + ShowHandButton.toString() + '\n' + award);
  // Modern browsers track each winner's actual arrival. Use the same travel
  // time as the CSS fallback and the per-winner stack presentation.
  replaceOne('function AnimatedPotAward({award, to, land, sound})',
    'function AnimatedPotAward({award, to, land, sound, flightMs})');
  replaceOne("duration:620, easing:'cubic-bezier(.25,.65,.3,1)', fill:'forwards'",
    "duration:flightMs, easing:'linear', fill:'both'");
  replaceOne('delay:280,duration:180', 'delay:2500,duration:300');
  replaceOne('[land, award.uid, award.delay, sound]', '[land, award.uid, award.delay, sound, flightMs]');
  replaceOne('award, to:seatPos(ix), land:awardReceipts.land', 'award, flightMs:resultPresentation.flightMs, to:seatPos(ix), land:awardReceipts.land');
  replaceOne("typeof Element.prototype.animate === 'function' || onIPhone", "typeof Element.prototype.animate === 'function'");
  const handStatus = 'const heroHandStatus =';
  replaceOne(handStatus, `const footerHand = liveGame.phase === 'showdown' && liveGame.handN === gs.handN &&
    liveGame.showdownAt === gs.showdownAt ? showdownHand(liveSeat, liveGame, srvEngine) : null;
  ` + handStatus);
  const footer = 'className: "fa-solid fa-comment-dots"\n  })), React.createElement("div", {\n    role:\'status\',';
  replaceOne(footer, footer.replace('})), React.createElement', ` })), isSeated && gs.phase === 'showdown' &&
    footerHand && React.createElement(ShowHandButton, {
      key: tableDocId + ':' + handKey, count:footerHand.count, shown:footerHand.shown,
      reportError:()=>showToast('Could not show your hand. Try again before the next deal.', 'error'),
      onShow:()=>srvEngine ? window.fb.fx('pkReveal',{tableId:tableDocId}) :
        window.fb.updateDoc(tblRef(),{[\`players.\${user.uid}.reveal\`]:true,[\`players.\${user.uid}.mucked\`]:false})
    }), React.createElement`));
  const seatCount = "'data-seat-count': layoutN,";
  replaceOne(seatCount, seatCount + "\n    'data-omaha-fan': String(gs.currentGameType || setts.baseGameType || '').startsWith('Omaha') || undefined,");
  const defaultRows = "localStorage.getItem('pkPlo7Layout') === 'fan' ? 'fan' : 'rows'; } catch (_) { return 'rows'; }";
  replaceOne(defaultRows, "localStorage.getItem('pkPlo7Layout') === 'rows' ? 'rows' : 'fan'; } catch (_) { return 'fan'; }");
  const count = "'data-card-count': nC,";
  if (source.split(count).length !== 3) throw Error('Omaha card count template changed');
  source = source.split(count).join(count + "\n        'data-omaha-count': nC >= 4 && nC <= 7 ? nC : undefined,");
  for (const index of ['displayIndex','ci']) {
    const rotation = 'transform: pokerFanTransform(' + index + ', nC, hidden),';
    replaceOne(rotation, rotation + "\n          '--omaha-card-angle': (" + index + " - (nC - 1) / 2) * (hidden ? 9 : 10) + 'deg',");
  }
  const size = '"data-card-size": size || \'md\',';
  replaceOne(size, size + '\n    "data-printed-face": CARD_VALUES.includes(String(card.val)) && SUITS.includes(card.suit) || undefined,\n    "aria-label": String(card.val) + card.suit,');
  const style = 'height: D.h,\n      // winning-combination';
  replaceOne(style, "height: D.h,\n      '--face-x': CARD_VALUES.indexOf(String(card.val))*100/(CARD_VALUES.length-1)+'%',\n      '--face-y': (SUITS.indexOf(card.suit) + (!deck4 && SUITS.indexOf(card.suit)>=2 ? 2 : 0))*20+'%',\n      // winning-combination");
  const podClass = source.indexOf('className: `player-pod cursor-pointer');
  const start = source.lastIndexOf('React.createElement("div", {',podClass);
  const end = source.indexOf(', setts.isDealerChoice && gs.dcUid',podClass);
  if(podClass<0 || start<0 || end<podClass) throw Error('Player portrait template changed');
  const original = source.slice(start,end);
  const portrait = original.slice(0,original.indexOf('{')+1) + '\n      ' + original.slice(original.indexOf('className:'))
    .replace('backgroundImage: `url(${avatarUrl(p)})`',"backgroundImage: `url(${avatarUrl(p)})`, '--turn-arc': isTurn ? timerPct*360+'deg' : undefined");
  const behavior = original.slice(original.indexOf('{')+1,original.indexOf('className:')).trim();
  source = source.slice(0,start) + source.slice(end+2);
  const label = 'className: "poker-player-info mt-1';
  const labelAt=source.indexOf(label);
  if(labelAt<0) throw Error('Missing player information');
  const labelStart=source.lastIndexOf('React.createElement("div", {',labelAt)+'React.createElement("div", {'.length;
  source=source.slice(0,labelStart)+'\n      '+behavior+'\n      '+source.slice(labelAt);
  replaceOne(label,'className: "poker-player-info poker-seat-plaque mt-1');
  const name='}, React.createElement("div", {\n      className: "poker-player-name';
  replaceOne(name,'}, '+portrait+', React.createElement("div", {\n      className: "poker-player-name');
  const dealer = "gs.dealerUid === p.uid && React.createElement('span', {className:'poker-dealer-marker', 'aria-label':'Dealer'}, 'D')";
  replaceOne(', ' + dealer + '), React.createElement', '), React.createElement');
  const portraitChildren = '}, !isMe && noteColors[seatNotes?.[p.uid]?.color]';
  replaceOne(portraitChildren, '}, ' + dealer + ', !isMe && noteColors[seatNotes?.[p.uid]?.color]');
  const fan="    for (const [fan, shift] of adjustments) fan.style.setProperty('--poker-fan-x',shift+'px');";
  replaceOne(fan,fan+'\n    ('+placeSeatLabels.toString()+')(field,base);');
  const title = "const tableTitle = setts.tableName || setts.name || tableVariant;";
  replaceOne(title,title + "\n  const feltTitle = setts.tableName || setts.name || tableState.name || tour?.name || tableVariant;");
  const branding = "React.createElement('strong', {className:'poker-felt-wordmark'}, 'POKERTEN')";
  replaceOne(branding, `desktopTable && React.createElement('span',{className:'poker-felt-table-line',dir:'auto',title:[feltTitle,tableClubName].filter(Boolean).join(' · ')},
    [feltTitle,tableClubName].filter(Boolean).join(' · ')),
    desktopTable && React.createElement('span',{className:'poker-felt-game-line',dir:'ltr'},
    [feltTitle===tableVariant?'':tableVariant,tableStakes].filter(Boolean).join(' · ')), ` + branding);
  const rows = "community.querySelectorAll('.poker-board,.poker-total-pot')";
  replaceOne(rows,"community.querySelectorAll('.poker-board,.poker-total-pot,.poker-table-caption:has(.poker-felt-table-line)')");
  return require('./locales/hand-clearance.cjs').applyHandClearance(source);
}

// A server seat's public card count survives private-hand refreshes. Only the
// table's showdown state can confirm that the hand has been exposed to others.
function showdownHand(player, game, server) {
  if (!player || player.left || game.phase !== 'showdown' ||
      !['active','folded','busted'].includes(player.status)) return null;
  const count = server ? player.cardCount : player.cards?.length;
  if (!Number.isInteger(count) || count < 1) return null;
  const tabled = !game.earlyWin && !player.mucked && player.status !== 'folded';
  const shown = (player.reveal === true || tabled) && player.cards?.length === count;
  return {count, shown};
}

function ShowHandButton({count, shown, onShow, reportError}) {
  const inFlight = React.useRef(false);
  const [busy,setBusy] = React.useState(false);
  if (shown) return React.createElement('span',{className:'poker-footer-shown'},'✓ SHOWN');
  async function reveal() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try { await onShow(); }
    catch (_) { reportError(); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return React.createElement('button',{
    type:'button',className:'poker-footer-show',disabled:busy,onClick:reveal,
    'aria-label':'Show all '+count+' of your cards to the table'
  }, React.createElement('strong',null,busy ? 'SHOWING…' : 'SHOW HAND'),
     React.createElement('small',null,count+' cards'));
}

function placeSeatLabels(field, base) {
  const plaques = Array.from(field.querySelectorAll('.poker-seat-plaque'));
  const compact = base.height < 730 && Number(field.dataset.seatCount) >= 5 &&
    !field.closest('[data-desktop-client]');
  const sharedPivot = field.hasAttribute('data-omaha-fan') && !field.querySelector('.poker-own-fan[data-hand-layout="rows"]');
  const hands = compact ? Array.from(field.querySelectorAll('.poker-hole-cards'), fan => {
    const rectangles = [fan, ...fan.querySelectorAll('.card-face,.card-back')].map(n => n.getBoundingClientRect());
    return {owner:fan.closest('.poker-seat'),tucked:fan.hasAttribute('data-omaha-count') && sharedPivot,
      left:Math.min(...rectangles.map(r=>r.left)), right:Math.max(...rectangles.map(r=>r.right)),
      top:Math.min(...rectangles.map(r=>r.top)), bottom:Math.max(...rectangles.map(r=>r.bottom))};
  }) : [];
  if (hands.length) {
    const community=field.querySelector('.poker-community');
    const translated=parseFloat(community?.style.getPropertyValue('--poker-board-shift')) || 0;
    for (const row of community?.querySelectorAll('.poker-board,.poker-total-pot') || []) {
      const r=row.getBoundingClientRect();
      hands.push({left:r.left,right:r.right,top:r.top-translated,bottom:r.bottom-translated});
    }
  }
  const positions = plaques.map(plaque => {
    const bounds = plaque.getBoundingClientRect();
    const previous = parseFloat(plaque.style.getPropertyValue('--plaque-shift')) || 0;
    const previousY = parseFloat(plaque.style.getPropertyValue('--plaque-lift')) || 0;
    const x = bounds.left - previous, y = bounds.top - previousY;
    const left = Math.max(base.left+3, Math.min(x, base.right-3-bounds.width));
    return {plaque, bounds, previous, previousY, x, y, left, right:left+bounds.width, top:y, bottom:y+bounds.height};
  });
  for (const pos of positions) {
    const {plaque, bounds, previous, previousY, x, y} = pos;
    if (hands.length && !plaque.closest('.poker-seat-hero')) {
      // Test edges of the few obstacles near this seat. Moving the plaque a
      // little vertically usually restores clearance while keeping the cards fixed.
      const obstacles = [...hands, ...positions.filter(other=>other!==pos)]
        .filter(o=>!(o.tucked && o.owner===plaque.closest('.poker-seat')) && o.bottom>y-64 && o.top<pos.bottom+64 && o.right>pos.left-110 && o.left<pos.right+110);
      const xs = [pos.left], ys = [y];
      for (const o of obstacles) {
        xs.push(o.left-bounds.width-2, o.right+2);
        ys.push(o.top-bounds.height-2, o.bottom+2);
      }
      let best = Infinity, bestX = pos.left, bestY = y;
      candidates: for (const top of ys) for (const left of xs) {
        const dx=left-pos.left, dy=top-y, right=left+bounds.width, bottom=top+bounds.height;
        if (Math.abs(dy)>64 || Math.abs(dx)>110 || left<base.left+2 || right>base.right-2) continue;
        let score=dx*dx+dy*dy*2;
        for (const o of obstacles) score+=1000*Math.max(0,Math.min(right+1,o.right)-Math.max(left-1,o.left))*
          Math.max(0,Math.min(bottom+1,o.bottom)-Math.max(top-1,o.top));
        if (score<best) {best=score; bestX=left; bestY=top;}
        if (best===0) break candidates;
      }
      pos.left=bestX; pos.right=bestX+bounds.width; pos.top=bestY; pos.bottom=bestY+bounds.height;
    }
    const shift=Math.round((pos.left-x)*10)/10, lift=Math.round((pos.top-y)*10)/10;
    if (shift!==previous) plaque.style.setProperty('--plaque-shift',shift+'px');
    if (lift!==previousY) plaque.style.setProperty('--plaque-lift',lift+'px');
    const seat=plaque.closest('.poker-seat');
    if (sharedPivot && seat.querySelector('.poker-opponent-fan[data-omaha-count]')) {
      seat.style.setProperty('--omaha-seat-lift',lift+'px');
    }
    const hero=plaque.closest('.poker-seat-hero');
    if (!hero) continue;
    for (const label of hero.querySelectorAll('.poker-hand-status,.poker-bet-hero,.poker-result-meta:not(:empty)')) {
      const rect=label.getBoundingClientRect();
      const moved=parseFloat(label.style.getPropertyValue('--seat-detail-shift')) || 0;
      const offset=Math.max(0,Math.min(base.right-rect.right+moved-3,bounds.right+shift-previous+7-rect.left+moved));
      label.style.setProperty('--seat-detail-shift',Math.round(offset*10)/10+'px');
    }
  }
}
module.exports={applyCardPresentation};
