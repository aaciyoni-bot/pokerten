'use strict';

const {inPeriod} = require('./settlementPeriod');
const tournament = row => row.kind === 'tournament' || row.game === 'tournament' || String(row.tableId || '').startsWith('tournament:');
const cents = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n * 100)) ? Math.round(n * 100) : null;
const validTime = n => Number.isSafeInteger(n) && n > 0;
const total = (a,b) => a === null || b === null || !Number.isSafeInteger(a+b) ? null : a+b;

// Before a re-entry overwrites registeredAt, successful late registrations leave
// a seat receipt. A surviving pre-start registration has a matching wallet debit.
function registrationTimes(t,p,uid,n,history) {
  const late = history.requests.filter(r => r.scope === 'tournament' && r.uid === uid && r.result?.tableId && validTime(r.at))
    .map(r => r.at).sort((a,b) => a-b);
  if (late.length === n+1) return late.slice(0,-1).concat(p.registeredAt);
  if (late.length !== n || !validTime(t.startedAt)) return null;
  const debit = cents(t.buyIn + (t.fee || 0) + (t.bountyFree ? 0 : (t.bounty || 0)));
  const initial = history.ledger.filter(row => row.at <= t.startedAt && validTime(row.at) &&
    row.movements?.some(m => m.uid === uid && m.amount < 0 && cents(-m.amount) === debit))
    .map(row => row.at).sort((a,b) => b-a)[0];
  if (!initial && t.buyIn > 0) return null;
  return [initial || t.startedAt,...late.slice(0,-1),p.registeredAt];
}

async function entryBase(t,p,uid,from,to,loadHistory) {
  const initial = cents(t.buyIn), again = cents(t.reentryBuyIn ?? t.buyIn);
  const n = p.reentries ?? 0, last = p.registeredAt;
  if (p.isBot || uid.startsWith('bot_') || p.fundingUid && p.fundingUid !== uid ||
      t.demoOnly || t.refundedAt || t.status === 'cancelled' && t.cancellationAccounting !== 'retained-no-automatic-refund') return 0;
  const lower = t.createdAt, upper = validTime(last) ? last : t.finishedAt || t.cancelledAt;
  if (validTime(lower) && lower >= to || validTime(upper) && upper < from) return 0;
  if (!Number.isSafeInteger(n) || n < 0 || initial === null || again === null) return null;
  const gross = initial + n * again;
  if (!gross || p.paid === 0) return 0;
  if (cents(p.paid) === null || cents(p.paid) < gross) return null;
  if (validTime(lower) && lower >= from && validTime(upper) && upper < to) return gross;
  const inside = at => at >= from && at < to;
  if (!validTime(last)) return null;
  if (!n) return inside(last) ? initial : 0;
  const times = registrationTimes(t,p,uid,n,await loadHistory());
  if (!times) return null;
  return times.reduce((sum,at,i) => sum + (inside(at) ? i ? again : initial : 0),0);
}

const data = snap => snap.docs.map(d => d.data());
async function append(tx,db,cid,auth,view,policy) {
  if (!['owner','agent'].includes(auth.role) || !policy || !Number.isInteger(policy.percent) ||
      policy.percent <= 0 || policy.percent > 100 || !validTime(policy.startAt) || view.needsPeriodStart) return view;
  const period = view.cycle, now = Date.now(), end = Math.min(now+1,period.endAt ?? now+1);
  if (!Number.isSafeInteger(period.startAt)) return view;
  const start = Math.max(period.startAt,policy.startAt);
  const byClub = name => db.collection(name).where('clubId','==',cid);
  const [members,events,games] = await Promise.all([
    tx.get(byClub('memberships').select('uid','username','role','status','agentUid','isBot')),
    start < end ? tx.get(byClub('tournaments').select('status','authorityVersion','demoOnly','createdAt','startedAt','finishedAt','refundedAt','cancelledAt','cancellationAccounting','buyIn','reentryBuyIn','fee','bounty','bountyFree','players')) : null,
    view.legacy ? tx.get(byClub('gameLog').select('uid','at','profit','rakeSource','tableId','game')) : null
  ]);
  const accounts = view.legacy ? view.legacyReport.agents || [] : view.agents || [view.agent].filter(Boolean);
  const agentIds = new Set(accounts.map(a => a.uid || a.agentId));
  const roster = new Map(data(members).filter(m => !m.isBot && ['approved','banned'].includes(m.status)).map(m => [m.uid,m]));
  for (const m of roster.values()) if (['agent','manager','club_owner'].includes(m.role)) agentIds.add(m.uid);
  const rows = new Map();
  const legacyPlayers = new Map((view.legacyReport?.players || []).map(p => [p.uid,p]));
  const journalAgent = new Map();
  function row(uid,agentId) {
    const m = roster.get(uid), p = legacyPlayers.get(uid);
    if ((!m && !p) || uid === auth.club.ownerUid || uid.startsWith('bot_')) return null;
    const owner = agentIds.has(uid) ? uid : agentId || (p ? p.agentUid : m?.agentUid) || 'club';
    if (auth.role === 'agent' && owner !== auth.uid) return null;
    const key = JSON.stringify([uid,owner]);
    if (!rows.has(key)) rows.set(key,{uid,agentId:owner,name:p?.name || m?.username || uid,agentName:roster.get(owner)?.username || owner,tournamentNet:0,buyIns:0,share:0});
    return rows.get(key);
  }
  if (view.legacy) {
    for (const g of data(games)) {
      if (!legacyPlayers.has(g.uid) || !tournament(g) || g.rakeSource === 'bot' || !inPeriod(g.at,period,now)) continue;
      const target = row(g.uid);
      if (target) target.tournamentNet += Math.round((g.profit || 0)*100);
    }
  } else {
    for (const detail of view.details || []) {
      for (const line of detail.rows || []) {
        if (!tournament(line)) continue;
        const target = row(detail.playerId,detail.agentId);
        if (target) {
          target.tournamentNet += line.result;
          journalAgent.set(JSON.stringify([detail.playerId,line.tableId]),target.agentId);
        }
      }
    }
  }
  for (const doc of events?.docs || []) {
    const t = doc.data(), source = 'tournament:'+doc.id;
    if ((t.finishedAt || t.refundedAt || t.cancelledAt || Infinity) < start || t.createdAt >= end || t.demoOnly || t.refundedAt) continue;
    let history;
    const loadHistory = () => history ||= Promise.all([
      tx.get(db.collection('_pkRequests').where('result.tournamentId','==',doc.id).select('scope','uid','result.tableId','at')),
      tx.get(db.collection('_pkLedger').where('source','==',source).select('clubId','at','movements'))
    ]).then(([requests,ledger]) => ({requests:data(requests),ledger:data(ledger).filter(l => l.clubId === cid)}));
    for (const [uid,p] of Object.entries(t.players || {})) {
      if (!p || p.isBot || uid.startsWith('bot_')) continue;
      const target = row(uid,journalAgent.get(JSON.stringify([uid,source])));
      if (!target) continue;
      const amount = await entryBase(t,p,uid,start,end,loadHistory);
      target.buyIns = total(target.buyIns,amount);
    }
  }
  for (const r of rows.values()) r.share = r.agentId === 'club' ? 0 : r.buyIns === null ? null : Math.round(r.buyIns*policy.percent/100);
  return {...view,tournamentSettlement:{percent:policy.percent,startAt:policy.startAt,rows:[...rows.values()].filter(r => r.buyIns !== 0 || r.tournamentNet !== 0)}};
}
module.exports = {append,entryBase,registrationTimes};
