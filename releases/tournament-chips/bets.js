// Place each live bet near its owner after card and pot geometry has settled.
function positionTournamentBets(field) {
  const room = field.closest('[data-tournament-table]');
  if (!room) return;
  const nodes = [...field.querySelectorAll('.poker-bet[data-player-uid]')];
  if (!nodes.length) return;
  const rect = element => element.getBoundingClientRect();
  const bounds = rect(field), gap = 6;
  const obstacles = [...room.querySelectorAll('.poker-seat-plaque,.poker-hole-cards > span,.poker-board,.poker-hand-status,.poker-result-meta:not(:empty),.poker-table-tools button,.poker-action-dock')]
    .map(rect).filter(r => r.width && r.height);
  const pot = field.querySelector('.poker-total-pot');
  if (pot) {
    const p = rect(pot);
    if (p.width && p.height) obstacles.push({left:p.left-8, right:p.right+8, top:p.top-8, bottom:p.bottom+8});
  }
  const owners = new Map([...field.querySelectorAll('.poker-seat[data-player-uid]')].map(seat =>
    [seat.dataset.playerUid, seat.querySelector('.poker-seat-plaque')]));
  for (const node of nodes) {
    const owner = owners.get(node.dataset.playerUid);
    if (!owner) continue;
    const plaque = rect(owner), bet = rect(node), w = bet.width, h = bet.height;
    const cx = (plaque.left + plaque.right) / 2, cy = (plaque.top + plaque.bottom) / 2;
    const inward = cx < bounds.left + bounds.width / 2 ? plaque.right + gap : plaque.left - gap - w;
    const xs = [inward, bet.left, cx - w/2, plaque.left, plaque.right-w];
    const ys = [cy-h/2, bet.top, plaque.top-gap-h, plaque.bottom+gap];
    // Add nearby obstacle edges when cards or the central pot occupy an ideal slot.
    for (const r of obstacles) {
      if (r.left > plaque.right+w+gap || r.right < plaque.left-w-gap ||
          r.top > plaque.bottom+h+gap || r.bottom < plaque.top-h-gap) continue;
      xs.push(r.right+gap, r.left-gap-w);
      ys.push(r.bottom+gap, r.top-gap-h);
    }
    let best;
    for (const x0 of xs) for (const y0 of ys) {
      const x = Math.max(bounds.left+3, Math.min(x0, bounds.right-w-3));
      const y = Math.max(bounds.top+3, Math.min(y0, bounds.bottom-h-3));
      const distance = (cx-x-w/2)**2 + (cy-y-h/2)**2;
      const preference = distance + 0.3*((x-inward)**2 + (y+h/2-cy)**2);
      if (best && best.area === 0 && preference >= best.preference) continue;
      let area = 0;
      for (const r of obstacles) area += Math.max(0,Math.min(x+w+gap,r.right)-Math.max(x-gap,r.left)) *
        Math.max(0,Math.min(y+h+gap,r.bottom)-Math.max(y-gap,r.top));
      if (!best || area < best.area || (area === best.area && preference < best.preference)) {
        best = {x,y,area,preference};
      }
    }
    node.style.setProperty('--tournament-bet-x',(best.x-bet.left)+'px');
    node.style.setProperty('--tournament-bet-y',(best.y-bet.top)+'px');
    obstacles.push({left:best.x, right:best.x+w, top:best.y, bottom:best.y+h});
  }
  field.setAttribute('data-tournament-bets-placed','');
}
