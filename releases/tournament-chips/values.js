// Select exact denominations on a common tournament scale for every seat.
function tournamentChipValues(amount, unit) {
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return [];
  const faces = [];
  for (let power = 1; power <= cents; power *= 10) {
    const factors = power >= 10000 ? [1, 5] : [1, 2, 2.5, 5];
    for (const factor of factors) {
      const face = power * factor;
      if (Number.isSafeInteger(face) && face <= cents) faces.push(face);
    }
  }
  const target = Math.min(28, Math.ceil(amount / unit), Math.ceil(4 * Math.log2(1 + amount / (4 * unit))));
  function makeChange(value, top) {
    const coins = [];
    for (let i = top; i >= 0 && value; i--) {
      while (value >= faces[i]) { coins.push(faces[i]); value -= faces[i]; }
    }
    return coins;
  }
  const values = makeChange(cents, faces.length - 1);
  // Exchange the largest chips first. Every displayed face is a denomination.
  for (let i = faces.length - 1; i > 0 && values.length < target; i--) {
    const smaller = makeChange(faces[i], i - 1);
    if (smaller[smaller.length - 1] < unit * 100) continue;
    for (let at = values.indexOf(faces[i]); at >= 0 && values.length + smaller.length - 1 <= target; at = values.indexOf(faces[i])) {
      values.splice(at, 1, ...smaller);
    }
  }
  return values.sort((a, b) => b - a);
}
