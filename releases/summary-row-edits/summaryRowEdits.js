'use strict';

const {createHash} = require('node:crypto');
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
const validId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const validRate = n => n === null || Number.isInteger(n) && n >= 0 && n <= 10000;

function periodFor(view) {
  if (view.dateRange) return {from: view.dateRange.fromAt, to: view.dateRange.toAt};
  return {cycle: view.cycle.id, start: view.cycle.startAt};
}
function collection(root, period, fail) {
  if (!period || typeof period !== 'object') fail('invalid-argument','Missing settlement period.');
  let key;
  if (validTime(period.from) && validTime(period.to) && period.from < period.to) key = ['range',period.from,period.to];
  else if (validId(period.cycle) && validTime(period.start)) key = ['cycle',period.cycle,period.start];
  else fail('invalid-argument','Invalid settlement period.');
  return root.collection('summaryPeriods').doc(digest(key)).collection('rows');
}

async function read(tx, root, auth, view, fail) {
  if (!['owner','agent'].includes(auth.role) || view.needsPeriodStart || !view.cycle || !validTime(view.cycle.startAt)) return view;
  const period = periodFor(view);
  const rows = collection(root, period, fail);
  const snap = await tx.get(auth.manager ? rows : rows.where('agentId','==',auth.uid));
  return {...view, summaryEdits:{period, canEdit:auth.manager, rows:snap.docs.map(d => {
    const {playerId,agentId,edit,revision} = d.data();
    return {playerId,agentId,edit,revision};
  })}};
}

async function save(tx, root, auth, input, fail, now) {
  if (!auth.manager) fail('permission-denied','Only club managers may edit this summary.');
  const {playerId,agentId,revision,requestId,edit,period} = input;
  if (!validId(playerId) || !validId(agentId) || !validId(requestId) ||
      !Number.isSafeInteger(revision) || revision < 0) fail('invalid-argument','Invalid row or revision.');
  let next = null;
  if (edit !== null) {
    if (!edit || typeof edit.excluded !== 'boolean' || !validRate(edit.cashBps) || !validRate(edit.tournamentBps) ||
        !Number.isSafeInteger(edit.discount) || edit.discount < 0) fail('invalid-argument','Invalid percentage or discount.');
    if (edit.excluded || edit.cashBps !== null || edit.tournamentBps !== null || edit.discount > 0) {
      next = {cashBps:edit.cashBps,tournamentBps:edit.tournamentBps,discount:edit.discount,excluded:edit.excluded};
    }
  }
  const ref = collection(root,period,fail).doc(digest([agentId,playerId]));
  const snap = await tx.get(ref);
  const prior = snap.exists ? snap.data() : null;
  if (prior && prior.requestId === requestId && prior.updatedBy === auth.uid && JSON.stringify(prior.edit, ['cashBps','tournamentBps','discount','excluded']) === JSON.stringify(next, ['cashBps','tournamentBps','discount','excluded'])) {
    return {ok:true, revision:prior.revision, edit:prior.edit};
  }
  if ((prior?.revision || 0) !== revision) fail('aborted','This row was changed elsewhere. Reopen it to review the latest values.');
  const row = {agentId,playerId,revision:revision+1,edit:next,requestId,updatedBy:auth.uid,updatedAt:now};
  tx.set(ref,row);
  tx.set(root.collection('audit').doc(), {action:'summary-row-edit',period,agentId,playerId,uid:auth.uid,at:now,
    previous:prior?.edit ?? null, next, revision:row.revision});
  return {ok:true,revision:row.revision,edit:next};
}

module.exports = {read,save};
