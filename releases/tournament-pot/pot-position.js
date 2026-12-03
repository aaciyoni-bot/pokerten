// Rectangles use viewport coordinates. Keep the pot at its usual anchor when it fits.
// Otherwise choose the nearest free position to the community cards on the felt.
function tournamentPotPosition(pot, board, field, occupied) {
  const w = pot.width, h = pot.height;
  const minX = field.left + 4, maxX = Math.max(minX, field.right - w - 4);
  const minY = field.top + 4, maxY = Math.max(minY, field.bottom - h - 4);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function clearance(x, y) {
    return occupied.every(r => x + w <= r.left || x >= r.right || y + h <= r.top || y >= r.bottom);
  }
  const fits = (x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY && clearance(x, y);
  if (fits(pot.left, pot.top)) return {x: pot.left, y: pot.top};

  const midX = (board.left + board.right - w) / 2, midY = (board.top + board.bottom - h) / 2;
  const anchors = [[midX, board.top - h - 7], [midX, board.bottom + 7],
    [board.left - w - 8, midY], [board.right + 8, midY]];
  // Free placements can border either a card/player edge or the table boundary.
  const xs = new Set([minX, maxX]), ys = new Set([minY, maxY]);
  for (const [x, y] of anchors) {
    xs.add(clamp(x, minX, maxX)); ys.add(clamp(y, minY, maxY));
  }
  for (const r of occupied) {
    xs.add(clamp(r.left - w, minX, maxX)); xs.add(clamp(r.right, minX, maxX));
    ys.add(clamp(r.top - h, minY, maxY)); ys.add(clamp(r.bottom, minY, maxY));
  }
  let best, distance = Infinity;
  for (const x of xs) for (const y of ys) {
    const cost = Math.min(...anchors.map(([ax, ay]) => (x - ax) ** 2 + (y - ay) ** 2))
      + .03 * ((x - pot.left) ** 2 + (y - pot.top) ** 2);
    if (cost < distance && clearance(x, y)) {
      best = {x, y}; distance = cost;
    }
  }
  return best;
}

function placeTournamentPot(field) {
  const room = field.closest('[data-tournament-table]');
  if (!room) return;
  const pot = field.querySelector('.poker-total-pot'), board = field.querySelector('.poker-board');
  if (!pot || !board || !pot.offsetWidth) return;

  const box = n => n.getBoundingClientRect();
  function visibleRects(scope, selector) {
    return [...scope.querySelectorAll(selector)].filter(node => node.offsetWidth && node.offsetHeight &&
      getComputedStyle(node).visibility !== 'hidden').map(box);
  }
  const seats = visibleRects(field, '.poker-seat-plaque,.poker-seat-action,.poker-hole-cards > span,.poker-result-meta:not(:empty),.poker-hand-status,.poker-empty-seat,.poker-leave-status');
  const controls = visibleRects(room, '.poker-table-tools button,.poker-action-buttons,.poker-action-meta');
  const blockers = seats.concat(controls), bounds = box(field), r = box(pot);
  const boards = visibleRects(field, '.poker-board');
  const community = board.closest('.poker-community');
  const padded = (item, gap) => ({left:item.left-gap, right:item.right+gap, top:item.top-gap, bottom:item.bottom+gap});
  const seatGap = room.hasAttribute('data-desktop-client') ? 16 : 14;

  // Prefer a small shift of the central group as a whole, keeping the pot centered
  // above the cards. The felt caption can yield its space to a hand in a short window.
  const shift = tournamentBoardShift([{rect:r, gap:seatGap}, ...boards.map(rect=>({rect, gap:6}))], blockers, bounds, r.height+seatGap);
  if (shift !== null) {
    field.removeAttribute('data-pot-in-header');
    if (shift) {
      const old = parseFloat(community.style.getPropertyValue('--poker-board-shift')) || 0;
      community.style.setProperty('--poker-board-shift', (old+shift)+'px');
      const caption = community.querySelector('.poker-table-caption');
      if (caption) {
        const c = box(caption);
        if (blockers.some(b => c.left < b.right+4 && c.right > b.left-4 && c.top < b.bottom+4 && c.bottom > b.top-4))
          community.dataset.captionObscured = 'true';
      }
    }
    return;
  }
  const occupied = [...seats.map(b=>padded(b,seatGap)), ...controls.map(b=>padded(b,6)), ...boards.map(b=>padded(b,6))];
  const point = tournamentPotPosition(r, box(board), bounds, occupied);
  // On a truly saturated surface the banner reserves a normal-flow text slot.
  field.toggleAttribute('data-pot-in-header', !point);
  if (point) {
    pot.style.translate = (point.x-r.left)+'px '+(point.y-r.top)+'px';
    const caption = community.querySelector('.poker-table-caption');
    if (caption) {
      const c = box(caption);
      if (point.x < c.right+4 && point.x+r.width > c.left-4 && point.y < c.bottom+4 && point.y+r.height > c.top-4)
        community.dataset.captionObscured = 'true';
    }
  }
}

function tournamentBoardShift(rows, blockers, field, limit) {
  const excluded = [];
  let min = -limit, max = limit;
  for (const {rect, gap} of rows) {
    min = Math.max(min, field.top+4-rect.top);
    max = Math.min(max, field.bottom-4-rect.bottom);
    for (const b of blockers) {
      if (rect.right > b.left-gap && rect.left < b.right+gap)
        excluded.push([b.top-gap-rect.bottom, b.bottom+gap-rect.top]);
    }
  }
  const candidates = [0, min, max, ...excluded.flat()];
  return candidates.filter(y => y >= min && y <= max).sort((a,b)=>Math.abs(a)-Math.abs(b))
    .find(y => excluded.every(([a,b])=>y <= a || y >= b)) ?? null;
}
