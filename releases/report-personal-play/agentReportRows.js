'use strict';

// Work on the authorized, read-only projection. Memberships, commissions and
// stored cycle snapshots are inputs to this report.
const amountFields = ['balance', 'onTables', 'chips', 'result', 'rake', 'openSessions', 'totalResult'];
const personalFields = ['uid', 'name', 'balance', 'onTables', 'chips', 'result', 'rake',
  'openSessions', 'recordedHands', 'handCountStatus', 'winnings', 'losses'];

function agencyTotal(account, rows) {
  const total = {...account, players: rows.length};
  for (const field of amountFields) {
    if (Number.isSafeInteger(account[field]) && rows.every(row => Number.isSafeInteger(row[field]))) {
      total[field] = rows.reduce((sum, row) => sum + row[field], 0);
    }
  }
  if (Number.isSafeInteger(account.toClub) && Number.isSafeInteger(account.result) &&
      Number.isSafeInteger(total.result)) {
    total.toClub = account.toClub + account.result - total.result;
  }
  return total;
}

function extendReport(legacy) {
  const project = legacy.projectLegacy;
  legacy.projectLegacy = function(full, auth) {
    const report = project(full, auth);
    if (auth.role !== 'agent' && auth.role !== 'owner') return report;
    const ownView = auth.role === 'agent';
    const accounts = new Set(full.agents.map(account => account.uid));
    if (ownView) accounts.add(auth.uid);
    const agency = player => accounts.has(player.uid) ? player.uid : player.agentUid;
    let players = report.players;
    if (ownView) {
      players = players.filter(player => agency(player) === auth.uid);
      if (!players.some(player => player.uid === auth.uid)) {
        const self = full.players.find(player => player.uid === auth.uid);
        if (self) players = [...players, Object.fromEntries(personalFields
          .filter(field => Object.hasOwn(self, field)).map(field => [field, self[field]]))];
      }
    }
    players = players.map(player => accounts.has(player.uid) ? {...player, agentUid: player.uid} : player);
    const groups = new Map();
    for (const player of players) {
      if (!groups.has(player.agentUid)) groups.set(player.agentUid, []);
      groups.get(player.agentUid).push(player);
    }
    const agents = report.agents.map(account => agencyTotal(account, groups.get(account.uid) || []));
    return {...report, players, agents, totals: ownView ? agents[0] || report.totals : report.totals};
  };
}

module.exports = {extendReport};
