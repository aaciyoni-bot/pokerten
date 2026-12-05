// Reserve space for the community cards when result labels appear at showdown.
function placeIPhoneTournamentRows(field) {
  const surface = field.getBoundingClientRect();
  if (!surface.height) return;
  const board = field.querySelector('.poker-board');
  if (!board) return;
  const boardHeight = board.getBoundingClientRect().height;
  const clearance = 6;

  function measureRows() {
    const rows = Array.from({length: 4}, () => ({above: 0, below: 0}));
    for (const seat of field.querySelectorAll('.poker-seat[data-iphone-row]')) {
      const row = rows[Number(seat.dataset.iphoneRow)];
      const plaque = seat.querySelector('.poker-seat-plaque').getBoundingClientRect();
      for (const part of seat.querySelectorAll('.poker-hole-cards > span.inline-block, .poker-result-meta:not(:empty)')) {
        const rect = part.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        row.above = Math.max(row.above, plaque.top - rect.top);
        row.below = Math.max(row.below, rect.bottom - plaque.top);
      }
      row.below = Math.max(row.below, plaque.height);
    }
    return rows;
  }
  const available = rows => surface.height - rows.reduce((sum, row) => sum + row.above + row.below, 0);
  const shortTable = surface.height <= 500;
  field.toggleAttribute('data-iphone-side-hands', shortTable);
  const veryShortTable = surface.height <= 400;
  field.toggleAttribute('data-iphone-low-hands', veryShortTable);
  let rows = measureRows();
  let free = available(rows);
  // Side-by-side hands already serve short tables. Use the same placement on
  // taller tables only when result labels leave too little room for the board.
  const results = field.querySelector('.poker-result-meta:not(:empty)');
  const required = boardHeight + 2 * clearance + 16;
  if (results && !shortTable && free < required) {
    field.setAttribute('data-iphone-side-hands', '');
    rows = measureRows();
    free = available(rows);
  }
  if (results && !veryShortTable && free < required) {
    field.setAttribute('data-iphone-low-hands', '');
    rows = measureRows();
    free = available(rows);
  }
  const marginLimit = Math.max(0, (free - boardHeight - 2 * clearance) / 4);
  const edge = Math.min(18, marginLimit, Math.max(0, free * .05));
  const gap = Math.min(18, marginLimit, Math.max(0, free * .06));
  const y = Array(4);
  y[3] = edge + rows[3].above;
  y[2] = y[3] + rows[3].below + gap + rows[2].above;
  y[0] = surface.height - edge - rows[0].below;
  y[1] = y[0] - rows[0].above - gap - rows[1].below;
  y.forEach((v, i) => field.style.setProperty('--iphone-row-' + i, v.toFixed(2) + 'px'));
  const upper = y[2] + rows[2].below;
  const lower = y[1] - rows[1].above;
  const pot = field.querySelector('.poker-total-pot');
  const potHeight = pot ? pot.offsetHeight + 7 : 0;
  const space = lower - upper;
  const headerPot = !!pot && space < boardHeight + potHeight + 16;
  field.toggleAttribute('data-pot-in-header', headerPot);
  const reserve = headerPot ? 0 : potHeight;
  const middle = (upper + lower + reserve) / 2;
  field.style.setProperty('--iphone-board-center', middle.toFixed(2) + 'px');
  const boardBox = board.getBoundingClientRect();
  const correction = surface.top + middle - (boardBox.top + boardBox.bottom) / 2;
  field.style.setProperty('--iphone-board-center', (middle + correction).toFixed(2) + 'px');
  const caption = field.querySelector('.poker-table-caption');
  if (caption) {
    const area = caption.getBoundingClientRect();
    caption.closest('.poker-community').toggleAttribute('data-iphone-caption-hidden', area.bottom > surface.top + lower - 3);
  }
}
