// Clockwise from the local player. Each slot identifies a row (top to bottom)
// and a column (left, centre, right), independent of the turn and card state.
const iPhoneOmahaSeats = {
  2:[31,1], 3:[31,0,2], 4:[31,20,1,22], 5:[31,20,0,2,22],
  6:[31,20,0,1,2,22], 7:[31,30,20,0,2,22,32], 8:[31,30,20,0,1,2,22,32],
  9:[31,30,20,10,0,2,12,22,32], 10:[31,30,20,10,0,1,2,12,22,32]
};
function anchorIPhoneOmahaHands(field, surface) {
  const community = field.querySelector('.poker-community');
  const room = field.closest('.poker-room');
  if (!community) return;
  const seats = [...field.querySelectorAll('.poker-seat[data-omaha-slot]')];
  const rows = [0,1,2,3].map(() => ({above:0,below:0,seats:[]}));
  const rect = n => n.getBoundingClientRect();
  const visible = n => n && n.offsetWidth && getComputedStyle(n).visibility !== 'hidden';
  for (const seat of seats) {
    const slot = Number(seat.dataset.omahaSlot), col = slot % 10;
    const row = rows[Math.floor(slot / 10)];
    const hero = seat.classList.contains('poker-seat-hero');
    const width = surface.width * (hero && seats.length < 7 ? .35 : .276);
    const x = col === 1 ? surface.width / 2 : col === 0 ? 3 + width/2 : surface.width - 3 - width/2;
    seat.style.setProperty('--omaha-plaque', width.toFixed(2)+'px');
    seat.style.setProperty('--omaha-x', x.toFixed(2)+'px');
    const plaque = rect(seat.querySelector('.poker-seat-plaque'));
    const fan = seat.querySelector('.poker-hole-cards');
    const cards = fan ? [...fan.querySelectorAll(':scope > span.inline-block')].map(rect) : [];
    if (cards.length) {
      const top = Math.min(...cards.map(c => c.top)), bottom = Math.max(...cards.map(c => c.bottom));
      const y = parseFloat(fan.style.getPropertyValue('--omaha-card-y') || '-6');
      fan.style.setProperty('--omaha-card-y',(y + plaque.top - 5 - bottom).toFixed(2)+'px');
      row.above = Math.max(row.above, bottom - top + 5);
    }
    row.below = Math.max(row.below, plaque.height);
    for (const label of seat.querySelectorAll('.poker-result-meta:not(:empty),.poker-hand-status,.poker-leave-status,.poker-bet-hero')) {
      if (visible(label)) row.below = Math.max(row.below, rect(label).bottom - plaque.top);
    }
    row.seats.push(seat);
  }
  const tools = room.querySelector('.poker-table-tools'), dock = room.querySelector('.poker-action-dock');
  const top = Math.max(0, visible(tools) ? rect(tools).bottom - surface.top : 0) + 8;
  const bottom = Math.min(surface.height, visible(dock) ? rect(dock).top - surface.top : surface.height) - 8;
  const used = rows.reduce((n,r)=>n+r.above+r.below,0);
  const boards = [...community.querySelectorAll('.poker-board')].filter(visible);
  const pot = community.querySelector('.poker-total-pot');
  const boardBoxes = boards.map(rect);
  const chips = field.querySelector('.poker-collected-pot');
  const potOffset = chips && visible(chips) ? -(rect(chips).width + 6) / 2 : 0;
  community.style.setProperty('--omaha-pot-x', potOffset.toFixed(2) + 'px');
  const potBox = pot && pot.offsetWidth ? rect(pot) : null;
  const natural = potBox ? [...boardBoxes, potBox] : boardBoxes;
  const centreSpace = bottom - top - used;
  const crowded = potBox && boardBoxes.length &&
    Math.max(...natural.map(b => b.bottom)) - Math.min(...natural.map(b => b.top)) + 12 > centreSpace;
  const headerPot = room.hasAttribute('data-tournament-table') && !!crowded;
  field.toggleAttribute('data-pot-in-header', headerPot);
  const boxes = headerPot || !visible(pot) ? boardBoxes : natural;
  const box = boxes.length
    ? {top:Math.min(...boxes.map(b => b.top)), bottom:Math.max(...boxes.map(b => b.bottom))}
    : {top:0,bottom:0};
  const extra=bottom-top-used-(box.bottom-box.top);
  const gap=Math.max(0, Math.min(28, extra/6));
  let upper=top+gap, lower=bottom-gap;
  for(const i of [0,1,3,2]) {
    const row=rows[i];
    if(!row.seats.length)continue;
    const y=i<2 ? upper+row.above : lower-row.below;
    row.seats.forEach(s=>s.style.setProperty('--omaha-y',y.toFixed(2)+'px'));
    if(i<2) upper=y+row.below+gap; else lower=y-row.above-gap;
  }
  if (!boxes.length) return;
  const middle=surface.top+(upper+lower)/2;
  const previous=parseFloat(community.style.getPropertyValue('--omaha-board-y')) || surface.height/2;
  community.style.setProperty('--omaha-board-y',(previous+middle-(box.top+box.bottom)/2).toFixed(2)+'px');
  const caption=community.querySelector('.poker-table-caption');
  field.toggleAttribute('data-room-for-caption',!!caption && rect(caption).bottom<=surface.top+lower-3);
}
