  // Place the board from its offset inside the community container. Never
  // accumulate a correction from the previous render or the previous hand.
  const origin = rect(community).top;
  const boardGroup = {
    top:Math.min(...boardBoxes.map(b => b.top)),
    bottom:Math.max(...boardBoxes.map(b => b.bottom))
  };
  const boardOffset = (boardGroup.top + boardGroup.bottom) / 2 - origin;
  const boardHalf = (boardGroup.bottom - boardGroup.top) / 2;
  const potSpace = Math.max(0, boardGroup.top - box.top);
  const minCenter = Math.max(top + boardHalf, surface.height * .36);
  const maxCenter = Math.max(minCenter, Math.min(bottom - boardHalf, surface.height * .65));
  const clamp = y => Math.max(minCenter, Math.min(maxCenter, y));
  const preferred = clamp((upper + lower + potSpace) / 2);
  const place = y => community.style.setProperty('--omaha-board-y', (y - boardOffset).toFixed(2) + 'px');
  place(preferred);
  // A seat can be shorter than its neighbour. Use the actual occupied
  // rectangles, but only search inside the central band of the felt.
  const blockers = seats.flatMap(seat => [...seat.querySelectorAll(
    '.poker-seat-plaque,.poker-hole-cards > span.inline-block,.poker-result-meta:not(:empty),.poker-hand-status'
  )].filter(visible).map(rect));
  if (visible(tools)) blockers.push(rect(tools));
  const bounds = {top:surface.top + top, bottom:surface.top + bottom};
  const moving = boards.map(node => ({rect:rect(node), gap:3}));
  const potRows = [];
  if (!headerPot && visible(pot)) {
    const amount = rect(pot);
    const right = visible(chips) ? amount.right + 6 + rect(chips).width : amount.right;
    potRows.push({rect:{top:amount.top,bottom:amount.bottom,left:amount.left,right},gap:3});
  }
  const closest = parts => tournamentBoardShift(parts, blockers, bounds, surface.height,
    minCenter - preferred, maxCenter - preferred);
  const shift = closest([...moving, ...potRows]) ?? closest(moving);
  if (shift) place(preferred + shift);
