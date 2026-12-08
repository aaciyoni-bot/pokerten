'use strict';

// Apply the club's settlement policy to report inputs before aggregation.
// Source records, player results and wallet balances are never modified here.
function tournament(row) {
  return row.kind === 'tournament' || row.game === 'tournament' ||
    typeof row.tableId === 'string' && row.tableId.startsWith('tournament:');
}

function games(rows, exclude) {
  return exclude ? rows.map(row => tournament(row) && row.rake ? {...row, rake: 0} : row) : rows;
}

function commissions(rows, exclude) {
  return exclude ? rows.filter(row => !tournament(row)) : rows;
}

module.exports = {games, commissions};

// A genuine tournament entry can have zero net and zero eligible rake.
// Count distinct events so such players remain visible without inventing hands.
function withEvents(full, rows, period, inPeriod, now) {
  const events = new Map();
  for (const row of rows) {
    if (!row.uid || !row.tableId || row.rakeSource === 'bot' ||
        !tournament(row) || !inPeriod(row.at, period, now)) continue;
    if (!events.has(row.uid)) events.set(row.uid,new Set());
    events.get(row.uid).add(row.tableId);
  }
  return {...full,players:full.players.map(p=>events.has(p.uid)
    ? {...p,games:Math.max(p.games||0,events.get(p.uid).size)} : p)};
}

// The agent's own player row is projected separately from assigned players.
function retainEvents(full, auth, view) {
  if (!auth.cashOnly || auth.role === 'player') return view;
  const counts = new Map(full.players.filter(p=>p.games>0).map(p=>[p.uid,p.games]));
  return {...view,players:view.players.map(p=>counts.has(p.uid)?{...p,games:counts.get(p.uid)}:p)};
}

function archive(snapshot, gameRows, agentRows, period, inPeriod) {
  // Remove only tournament amounts already included when the snapshot was made.
  function tournamentAmounts(rows, idField, valueField) {
    const amounts = new Map();
    for (const row of rows) {
      if (!row[idField] || row.rakeSource === 'bot' || !tournament(row) ||
          !inPeriod(row.at, period, snapshot.asOf) || !Number.isFinite(row[valueField])) continue;
      amounts.set(row[idField], (amounts.get(row[idField]) || 0) + Math.round(row[valueField] * 100));
    }
    return amounts;
  }
  const fees = tournamentAmounts(gameRows, 'uid', 'rake');
  const cuts = tournamentAmounts(agentRows, 'agentUid', 'amount');
  function subtract(amount, adjustment) {
    if (amount == null) return amount;
    return amount - Math.min(amount, adjustment || 0);
  }
  const players = snapshot.players.map(p => ({...p, rake:subtract(p.rake, fees.get(p.uid))}));
  const agents = snapshot.agents.map(a => {
    const commission = subtract(a.commission, cuts.get(a.uid));
    const rake = players.filter(p => p.agentUid === a.uid && p.uid !== a.uid)
      .reduce((sum, p) => sum + (p.rake || 0), 0);
    return {...a, rake:a.rake == null ? a.rake : rake, commission,
      toClub:a.toClub == null ? a.toClub : a.toClub + (a.commission - commission)};
  });
  const club = {...snapshot.club};
  if (club.rake != null) club.rake = players.filter(p => p.uid !== snapshot.ownerUid).reduce((s,p)=>s+(p.rake||0),0);
  if (club.commission != null) {
    const commission = agents.reduce((s,a) => s+(a.commission||0),0);
    if (club.toClub != null) club.toClub += club.commission - commission;
    club.commission = commission;
  }
  return withEvents({...snapshot,players,agents,club},gameRows,period,inPeriod,snapshot.asOf);
}
Object.assign(module.exports,{archive,withEvents,retainEvents});
