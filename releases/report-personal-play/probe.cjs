'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const legacy = require(path.join(path.resolve(process.argv[2]), 'legacySettlement.js'));
if (process.argv.includes('--candidate')) require('./agentReportRows').extendReport(legacy);

const member = (uid, role, agentUid) => ({uid, username: uid, role, agentUid, status: 'approved', balance: 50});
const members = [member('owner', 'club_owner'), member('a', 'agent', 'b'), member('b', 'agent'),
  member('p', 'player', 'a'), member('q', 'player', 'b'), member('d', 'player')];
const games = [['a', 22.5, 1.5], ['b', -9, 0.5], ['p', -3, 0.25], ['q', 11, 1], ['d', 1, 0]]
  .map(([uid, profit, rake]) => ({uid, profit, rake, at: 2000, rakeSource: 'human'}));
const fee = [{agentUid: 'a', amount: 1.25, accountingVersion: 2, rakeSource: 'human', at: 2000}];
const period = {id: 'date_range', status: 'range', historicalRange: true, legacy: true, startAt: 1000, endAt: 3000};
const full = legacy.buildLegacy(members, games, [], fee, {ownerUid: 'owner', period, now: 3000});
const snapshot = JSON.stringify(full);
function get(uid, role, input = full) {
  return legacy.projectLegacy(input, {uid, role, me: members.find(m => m.uid === uid)});
}
const owner = get('owner', 'owner');
assert.deepEqual(owner.players.filter(p => p.agentUid === 'a').map(p => p.uid).sort(), ['a', 'p']);
assert.deepEqual(owner.players.filter(p => p.agentUid === 'b').map(p => p.uid).sort(), ['b', 'q']);
assert.deepEqual([owner.totals.result, owner.totals.rake], [2250, 325]);
for (const [uid, ids, result, rake, due, commission] of [
  ['a', ['a', 'p'], 1950, 175, -2075, 125],
  ['b', ['b', 'q'], 200, 150, -200, 0],
]) {
  // The callable fetches the agent's own membership and assigned members.
  const subset = members.filter(m => m.uid === uid || m.agentUid === uid);
  const scoped = legacy.buildLegacy(subset, games, [], fee.filter(f => f.agentUid === uid),
    {ownerUid: 'owner', period, now: 3000});
  const own = get(uid, 'agent', scoped);
  assert.deepEqual(own.players.map(p => p.uid).sort(), ids);
  assert.deepEqual(own.agents.map(a => a.uid), [uid]);
  assert.ok(own.players.every(p => !('totalResult' in p) && !('totalRake' in p)));
  for (const account of [own.totals, owner.agents.find(a => a.uid === uid)]) {
    assert.deepEqual([account.players, account.result, account.rake, account.toClub, account.commission],
      [2, result, rake, due, commission]);
  }
  const self = own.players.find(p => p.uid === uid);
  assert.equal(self.winnings - self.losses, self.result);
}
const player = get('p', 'player');
assert.deepEqual(player.players.map(p => p.uid), ['p']);
assert.ok(!('agents' in player) && !('rake' in player.players[0]));
assert.equal(JSON.stringify(full), snapshot);
