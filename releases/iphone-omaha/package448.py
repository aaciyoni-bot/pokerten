"""Return the iPhone Omaha hero to the lower left and lower the side seats."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'iphone-table'))
from package445 import build, once

BASE = 'cfd78a4c2f30c877290e9841740f28fb211a191ee197e8bcee81330a6794cca6'


def apply(source):
    start = source.index('const iPhoneOmahaSeats = {')
    end = source.index('function anchorIPhoneOmahaHands', start)
    source = once(source, source[start:end], """const iPhoneOmahaSeats = {
  2:[30,1], 3:[30,0,2], 4:[30,20,1,22], 5:[30,20,0,2,22],
  6:[30,20,0,1,2,22], 7:[30,20,0,1,2,22,32], 8:[30,20,0,1,2,22,32,31],
  9:[30,20,10,0,2,12,22,32,31], 10:[30,20,10,0,1,2,12,22,32,31]
};
""")
    source = once(source, '    const x = col === 1 ? surface.width / 2 : col === 0 ? 3 + width/2 : surface.width - 3 - width/2;', """    // Leave room for the full six-card fan even while the hand is hidden.
    const left = hero ? surface.width * (seats.length < 7 ? .275 : .20) : 3 + width/2;
    const x = col === 1 ? surface.width / 2 : col === 0 ? left : surface.width - 3 - width/2;""")
    start = source.index('  let upper=top+gap, lower=bottom-gap;')
    end = source.index('  if (!boxes.length) return;', start)
    source = once(source, source[start:end], """  const sideDrop = Math.max(0, Math.min(24, extra / 8));
  let upper = top + gap, lower = bottom - gap;
  for (const i of [0, 1, 3, 2]) {
    const row = rows[i];
    if (!row.seats.length) continue;
    const y = i < 2 ? upper + row.above : lower - row.below;
    let maxDrop = 0;
    for (const seat of row.seats) {
      const side = Number(seat.dataset.omahaSlot) % 10 !== 1;
      const drop = i === 0 && side ? sideDrop : 0;
      maxDrop = Math.max(maxDrop, drop);
      seat.style.setProperty('--omaha-y', (y + drop).toFixed(2) + 'px');
    }
    if (i < 2) upper = y + maxDrop + row.below + gap;
    else {
      const gapAbove = i === 3 ? gap - Math.min(sideDrop, Math.max(0, gap - 6)) : gap;
      lower = y - row.above - gapAbove;
    }
  }
""")


    # A short viewport can fit the pot between the two outside seats even when
    # their result labels extend below the middle seat. Check each real box.
    mark = "  const caption=community.querySelector('.poker-table-caption');"
    start = source.index(mark, source.index('function anchorIPhoneOmahaHands'))
    source = source[:start] + """  if (extra < 0) {
    const blockers = seats.flatMap(seat => [...seat.querySelectorAll(
      '.poker-seat-plaque,.poker-hole-cards > span.inline-block,.poker-result-meta:not(:empty),.poker-hand-status'
    )].filter(visible).map(rect));
    const moving = boards.map(node => ({rect:rect(node), gap:3}));
    if (!headerPot && visible(pot)) {
      const amount = rect(pot);
      const right = visible(chips) ? amount.right + 6 + rect(chips).width : amount.right;
      moving.push({rect:{top:amount.top,bottom:amount.bottom,left:amount.left,right},gap:3});
    }
    const shift = tournamentBoardShift(moving, blockers, surface, surface.height);
    if (shift) {
      const boardY = parseFloat(community.style.getPropertyValue('--omaha-board-y'));
      community.style.setProperty('--omaha-board-y', (boardY + shift).toFixed(2) + 'px');
    }
  }
""" + source[start:]
    return once(source, '</style></head>', """@media (orientation:portrait) and (max-height:720px) {
  .poker-room[data-iphone][data-table-finish] .poker-table[data-iphone-omaha="standard"] .poker-seat-hero .poker-result-meta:not(:empty) {
    position: absolute !important; left: calc(100% + 4px) !important; top: 0 !important;
    width: max-content; max-width: 32cqw; margin: 0 !important;
  }
}
</style></head>""")


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2], base=BASE, version=447, patch=apply)
