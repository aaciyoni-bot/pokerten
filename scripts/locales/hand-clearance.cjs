'use strict';

// Choose a clear rectangle near the seat using the rendered sizes, including
// the corners of the rotated outside cards. Keep the largest comfortable hand.
function fitPokerHand(hand, field, obstacles) {
  const {panel, width, height, center, bottom} = hand, gap = 3;
  let best = null;
  for (const scale of [1,.94,.88,.82,.76,.7,.64,.58,.52,.46,.4]) {
    const w = width * scale, h = height * scale;
    const left = field.left + gap, right = field.right - gap, top = field.top + gap, limit = field.bottom - h - gap;
    if (right-left < w || limit < top) continue;
    const ideal = bottom - h;
    const ys = new Set([Math.max(top,Math.min(limit,ideal)), top, limit]);
    for (const b of obstacles) {
      if (b.top-h-gap >= top && b.top-h-gap <= limit) ys.add(b.top-h-gap);
      if (b.bottom+gap >= top && b.bottom+gap <= limit) ys.add(b.bottom+gap);
    }
    const sizeCost = ((1-scale) * (hand.hero ? 235 : 145)) ** 2;
    if (best && sizeCost >= best.score) break;
    for (const y of ys) {
      const dy = y-ideal, yCost = dy*dy*1.6 + sizeCost;
      if (best && yCost >= best.score) continue;
      let x = left;
      function consider(end) {
        if (end-x < w-.01) return;
        const start = Math.max(x, Math.min(end-w,center-w/2));
        const dx = start+w/2-center;
        const outsideLane = Math.max(0, hand.laneLeft-start, start+w-hand.laneRight);
        const score = yCost + dx*dx + 4*outsideLane*outsideLane + (y >= panel.bottom ? 1200 : 0);
        if (!best || score < best.score) best = {left:start,top:y,right:start+w,bottom:y+h,scale,score};
      }
      for (const b of obstacles) {
        if (b.top >= y+h+gap-.01 || b.bottom <= y-gap+.01 || b.right < x-gap) continue;
        consider(Math.min(right,b.left-gap));
        x = Math.max(x,b.right+gap);
        if (x+w > right+.01) break;
      }
      consider(right);
    }
  }
  return best;
}

function positionPokerCommunity(field) {
  if (!field) return;
  field.removeAttribute('data-hands-fitted');
  positionPokerBoardAndSeats(field);
  const room = field.closest('.poker-room[data-table-finish]');
  if (!room) return;
  const surface = field.getBoundingClientRect();
  if (!surface.width || !surface.height) return;
  const box = el => el.getBoundingClientRect();
  // Measure unanimated wrappers, even on the first frame of the deal.
  function bounds(parts) {
    const rects = parts.map(box);
    return {left:Math.min(...rects.map(r=>r.left)),right:Math.max(...rects.map(r=>r.right)),
      top:Math.min(...rects.map(r=>r.top)),bottom:Math.max(...rects.map(r=>r.bottom))};
  }
  const obstacles = Array.from(room.querySelectorAll('.poker-seat-plaque,.poker-hand-status,.poker-result-meta:not(:empty),.poker-bet,.poker-board,.poker-table-caption,.poker-total-pot,.poker-collected-pot,.poker-table-tools button,.poker-action-dock'))
    .filter(el=>getComputedStyle(el).visibility !== 'hidden').map(box).filter(r=>r.width && r.height);
  const hands = [];
  for (const fan of field.querySelectorAll('.poker-hole-cards')) {
    const seat = fan.closest('.poker-seat'), plaque = seat?.querySelector('.poker-seat-plaque');
    const parts = Array.from(fan.children).filter(el=>el.offsetWidth && el.offsetHeight);
    if (!plaque || !parts.length) continue;
    const panel = box(plaque), cards = bounds(parts), hero = seat.classList.contains('poker-seat-hero');
    const mid = (panel.left+panel.right)/2;
    const fanned = field.hasAttribute('data-omaha-fan') && fan.hasAttribute('data-omaha-count');
    hands.push({fan,parts,panel,hero,mid,width:cards.right-cards.left,height:cards.bottom-cards.top,
      center:fanned ? mid : (cards.left+cards.right)/2,
      bottom: Math.min(cards.bottom, panel.top-4), laneLeft:surface.left, laneRight:surface.right});
  }
  // Neighbours on the same rail row share its width. Reserve space before
  // placing any fan, so one wide Omaha hand cannot take its neighbour's slot.
  for (const hand of hands) for (const other of hands) {
    if (other === hand || Math.abs(hand.panel.top-other.panel.top) > Math.max(hand.panel.height,other.panel.height)*.8) continue;
    const edge = (hand.mid+other.mid)/2;
    if (other.mid < hand.mid) hand.laneLeft = Math.max(hand.laneLeft,edge);
    if (other.mid > hand.mid) hand.laneRight = Math.min(hand.laneRight,edge);
  }
  hands.sort((a,b)=>Number(b.hero)-Number(a.hero) || (a.laneRight-a.laneLeft)-(b.laneRight-b.laneLeft));
  for (const hand of hands) {
    obstacles.sort((a,b)=>a.left-b.left);
    hand.fit = fitPokerHand(hand,surface,obstacles);
    if (hand.fit) obstacles.push(hand.fit);
  }
  // Separate measurement and painting. The pre-existing translate/rotation
  // stays intact, including the original two-card Texas layout and row mode.
  for (const {fan,fit} of hands) {
    fan.style.setProperty('--hand-fit-scale',fit?.scale ?? 1);
    fan.style.setProperty('--hand-fit-x','0px');
    fan.style.setProperty('--hand-fit-y','0px');
  }
  field.setAttribute('data-hands-fitted','');
  const offsets = hands.filter(h=>h.fit).map(({fan,fit,parts})=>{
    const rect = bounds(parts);
    return {fan,dx:fit.left-rect.left,dy:fit.top-rect.top};
  });
  for (const {fan,dx,dy} of offsets) {
    fan.style.setProperty('--hand-fit-x',dx.toFixed(2)+'px');
    fan.style.setProperty('--hand-fit-y',dy.toFixed(2)+'px');
  }
}

function applyHandClearance(source) {
  const before = 'const positionPokerCommunity = field => {', after = 'const usePokerFlightPoints =';
  const obstacles = 'obstacles:[...holes,...panels]';
  if ([before,after,obstacles].some(marker=>source.split(marker).length !== 2)) throw Error('Poker hand layout changed');
  // Lay out seats and board before fitting private hands into the remaining
  // space. Their original positions must not push a board onto a live clock.
  return source.replace(obstacles, "obstacles:field.closest('.poker-room[data-table-finish]') ? panels : [...holes,...panels]")
    .replace(before, 'const positionPokerBoardAndSeats = field => {')
    .replace(after, () => fitPokerHand.toString()+'\n'+positionPokerCommunity.toString()+'\n'+after);
}
module.exports={applyHandClearance};
