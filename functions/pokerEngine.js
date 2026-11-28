/**
 * PokerTen — server-authoritative poker engine (cash + Spin & Cash).
 *
 * The server deals, counts and pays; clients only send requests and render.
 * Protocol + behavior are a faithful port of the client engine in index.html
 * (line refs per block). Tournaments stay on the client engine for now
 * are coordinated by pokerTournaments.js in the same transaction as settlement.
 *
 * State layout:
 *   tables/{id}                 — public doc (no deck, no live hole cards)
 *   tables/{id}/priv/{uid}      — {cards: Card[]} readable only by that uid
 *   tables/{id}/priv/_engine    — {deck: Card[]} server-only
 *
 * Every game mutation runs in a Firestore transaction over these docs, so
 * concurrent pkTick callers collapse to one winner.
 */
"use strict";

const crypto = require("crypto");
const {performance} = require("node:perf_hooks");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {getFirestore} = require("firebase-admin/firestore");
const C = require("./pokerCore");
const RangeModel = require("./pokerRangeModel");
const OpponentModel = require("./pokerOpponentModel");
const round2 = C.round2;
const A = require('./pokerAuthority');
const playerView = require('./pokerPlayerView');
const Tours = require('./pokerTournaments');
const {showdownDelay} = require('./pokerTournamentCore');
const {botName,renameGenericBots} = require('./botNames');
const {session:botSession,rotationGap,cashBotBuyIn,fixedCashLineup} = require('./botSessions');
const {prepareLedger} = require('./pokerLedger');

let _db = null;
const db = () => (_db = _db || getFirestore());

const {accessSecret, isGodAuth} = require('./godIdentity');

const BETTING = ["preflop", "flop", "turn", "river"]; // index.html:8951
const rnd = () => crypto.randomInt(0, 1000000) / 1000000; // CSPRNG in [0,1)

// CSPRNG Fisher–Yates over the client's deck builder (index.html:2114-2126).
function shuffledDeck() {
  const deck = [];
  for (const suit of C.SUITS) {
    for (const val of C.CARD_VALUES) deck.push({id: `${val}${suit}`, val, suit});
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/* ============================ pure game logic ============================
 * S = { settings, players, gameState, table, priv, deck, now }
 *   table: the remaining top-level doc fields we touch (spin*, history, handCount, clubId)
 *   priv:  {uid: Card[]} hole cards (server truth)
 * Transforms mutate S and push side-effects into S.effects:
 *   {type:'credit', uid, amount, fields?}          — membership wallet credit
 *   {type:'gameLog', entries:[{uid,username,profit,rake}]}
 *   {type:'rake', rake, uids}                      — distributeRake port
 * ======================================================================= */

const activesOf = (pl) => Object.values(pl).filter((p) => p.status === "active").sort((a, b) => a.seatIndex - b.seatIndex);
const bbOf = (settings) => (Number(settings.blinds) || 0.5) * 2;
const clonePlayers = (pl) => {
  const out = {};
  Object.entries(pl || {}).forEach(([k, p]) => out[k] = {...p, cards: [...(p.cards || [])]});
  return out;
};

// Spin blind escalation: no client timer exists (index.html §10), so the
// server doubles blinds every spinLevelSec from spinStartAt, capped at 2^12.
function spinLevel(S) {
  if (!S.settings.spinMode || !S.table.spinStartAt) return 0;
  const per = Math.max(30, Number(S.settings.spinLevelSec) || 180) * 1000;
  return Math.min(12, Math.max(0, Math.floor((S.now - S.table.spinStartAt) / per)));
}
function blindsOf(S) {
  if (S.tor) {
    if (BETTING.includes(S.gameState.phase) && S.gameState.handBB) return {sb:S.gameState.handSB,bb:S.gameState.handBB};
    const row=Tours.clock(S.tor,S.now).row;return {sb:row.sb,bb:row.bb};
  }
  const base = Number(S.settings.blinds) || 0.5;
  const sb = S.settings.spinMode ? round2(base * Math.pow(2, spinLevel(S))) : base;
  return {sb, bb: round2(sb * 2)};
}

// index.html:9067-9073
function firstAfterDealer(S) {
  const acts = activesOf(S.players).filter((p) => p.stack > 0);
  if (!acts.length) return null;
  const dealer = S.players[S.gameState.dealerUid];
  const dSeat = dealer ? dealer.seatIndex : -1;
  const after = acts.filter((p) => p.seatIndex > dSeat).concat(acts.filter((p) => p.seatIndex <= dSeat));
  return after[0] ? after[0].uid : null;
}

// startHand port — index.html:9494-9563. Returns 'dealt'|'dc'|'waiting'.
function tournamentReady(S) {
  return !S.tor || S.tor.status==='running' && !S.raw.tournament?.finished && !(S.raw.tournament?.balanceHoldUntil>S.now) && !Tours.clock(S.tor,S.now).inBreak &&
    (!['waiting','showdown'].includes(S.gameState?.phase)||!Object.keys(S.players||{}).some(uid=>S.tor.players?.[uid]?.removalRequested));
}
function startHand(S, forcedGameType) {
  OpponentModel.showdown(S);
  if (S.raw.closeRequested) return 'waiting';
  if (!tournamentReady(S)) return 'waiting';
  const g0 = S.gameState || {};
  const pl = clonePlayers(S.players);
  if(S.tor)for(const [uid,p]of Object.entries(pl))if(S.tor.players?.[uid]?.out&&p.stack===0&&!(p.pendingTournamentChips>0))delete pl[uid];
  Object.values(pl).forEach((p) => {
    if(S.tor&&p.pendingTournamentChips>0){p.stack=round2(p.stack+p.pendingTournamentChips);p.pendingTournamentChips=0;p.bustedAt=null;p._reported=false;}
    if (!S.tor && p.pendingTopUp>0) {
      const max=S.settings.maxBuyIn || (S.settings.maxBuyInBB||200)*blindsOf(S).bb;
      const add=Math.min(p.pendingTopUp,Math.max(0,round2(max-p.stack))),refund=round2(p.pendingTopUp-add);
      if(fixedCashLineup(S.settings,S.tor) && p.isBot && p.stack===0 && add>0){p.sitOut=false;p.sitOutNext=false;}
      p.stack=round2(p.stack+add);p.pendingTopUp=0;
      if(refund){p.buyTotal=round2((p.buyTotal||0)-refund);S.effects.push({type:'credit',uid:A.payee(p),amount:refund});}
    }
    if (p.sitOutNext) {
      p.sitOut = true;
      p.sitOutAt = S.now;
      p.sitAuto = false;
      p.sitOutNext = false;
    }
    if (p.leaveReq && !S.table.tournamentId) p.sitOut = true;
    delete p.manualControl;
    delete p.manuallyPlayedHand;
    p.cards = [];
    p.cardCount = 0;
    p.bet = 0;
    p.actionText = "";
    p.hasActed = false;
    p.reveal = false;
    p.mucked = false;
    p.status = p.stack > 0 ?
      (p.sitOut && !S.table.tournamentId && !S.settings.spinMode ? "sitout" : "active") :
      (["busted", "out"].includes(p.status) ? p.status : "sitout");
  });
  S.players = pl;
  S.priv = {}; // fresh hands only for this hand's actives
  const actives = activesOf(pl);
  if (actives.length < 2) {
    S.priv = Object.fromEntries(Object.keys(pl).map(uid => [uid, []]));
    S.deck = [];
    S.gameState = {...g0, resultSeats:null, lastAwards: [], lastWinners: null, lastWinAmount: 0, showdownAt: null, highestBet: 0, phase: "waiting", activeTurnUid: null, turnStartedAt: null, board: [], pots: [], allInReveal: false, earlyWin: false, ritOffer: null, ritAgree: null, board2: null, board3: null, rabbit: null};
    return "waiting";
  }
  const uids = actives.map((p) => p.uid);
  const dealerUid = uids[(uids.indexOf(g0.dealerUid) + 1) % uids.length];
  let dcUid = g0.dcUid || null;
  let dcAnchor = g0.dcAnchor || null;
  if (S.settings.isDealerChoice) { // index.html:9534-9544
    const n = uids.length;
    if (!dcUid || !dcAnchor || !uids.includes(dcUid) || !uids.includes(dcAnchor)) {
      dcAnchor = dealerUid;
      dcUid = uids[(uids.indexOf(dealerUid) - 1 + n) % n];
    } else if (dealerUid === dcAnchor) {
      dcUid = uids[(uids.indexOf(dcUid) - 1 + n) % n];
    }
  } else {
    dcUid = null;
    dcAnchor = null;
  }
  S.gameState = {...g0, resultSeats:null, dealerUid, dcUid, dcAnchor, board: [], pots: [], lastWinners: null, lastWinAmount: 0, lastAwards: [], allInReveal: false, earlyWin: false, ritOffer: null, ritAgree: null, board2: null, board3: null, rabbit: null};
  if (S.settings.isDealerChoice && dealerUid === dcUid) {
    S.gameState.phase = "dc_selection";
    S.gameState.activeTurnUid = null;
    S.gameState.turnStartedAt = S.now;
    return "dc";
  }
  const gt = forcedGameType || (S.settings.isDealerChoice ? (S.gameState.currentGameType || S.settings.baseGameType) : S.settings.baseGameType) || "NLH";
  executeDeal(S, gt);
  return "dealt";
}

// executeDeal port — index.html:9380-9468.
function executeDeal(S, gameType) {
  const pl = S.players;
  const {sb: sbAmt, bb: bbAmt} = blindsOf(S);
  const actives = activesOf(pl);
  const n = C.GAME_CARDS[gameType] || 2;
  if (gameType === 'Omaha 7' && !C.gameFitsTable(gameType, S.settings, Object.keys(pl).length)) {
    throw new HttpsError('failed-precondition', 'PLO7 requires a table with at most 5 seats');
  }
  if (actives.length * n + 8 > 52) throw new HttpsError('failed-precondition', 'Not enough cards for this game');
  const deck = shuffledDeck();
  actives.forEach((p) => {
    const hand = C.sortHoleCards(deck.splice(0, n)); // FRONT of the deck (index.html:9396)
    S.priv[p.uid] = hand;
    p.cards = []; // never public
    p.cardCount = n;
    p.bet = 0;
    p.hasActed = false;
    p.actionText = "";
  });
  S.table.handCount = (Number(S.table.handCount) || 0) + 1;
  const bombOn = Number(S.settings.bombEvery) > 0 && S.table.handCount % Number(S.settings.bombEvery) === 0;
  const aofN = S.settings.aofEvery === "orbit" ? actives.length : Number(S.settings.aofEvery) || 0;
  const aofOn = aofN > 0 && S.table.handCount % aofN === 0;
  // antes (index.html:9411-9416); bomb pot uses bombAnte×BB from everyone instead
  const anteAmt = bombOn ? round2((Number(S.settings.bombAnte) || 2) * bbAmt) : round2(Number(S.settings.ante) || 0);
  const tourRow=S.tor?Tours.clock(S.tor,S.now).row:null;
  const actualAnte=S.tor?(S.tor.anteType==='each'?tourRow.ante:0):anteAmt;
  // Accounting holds an unfinished hand at its exact opening value. Capture it
  // before antes/blinds; a short stack may pay less than the configured ante.
  const handStartWealth=Object.fromEntries(actives.map(p=>[p.uid,round2(p.stack)]));
  let anteTotal = 0;
  if (actualAnte > 0) {
    actives.forEach((p) => {
      const pay = Math.min(actualAnte, p.stack);
      p.stack = round2(p.stack - pay);
      anteTotal = round2(anteTotal + pay);
    });
  }
  const g = S.gameState;
  g.handSB=sbAmt;g.handBB=bbAmt;
  g.handStartWealth=handStartWealth;
  g.handStartStacks=Object.fromEntries(actives.map(p=>[p.uid,round2(p.stack+(S.tor&&S.tor.anteType==='each'?Math.min(tourRow.ante,S.raw.players[p.uid]?.stack||0):0))]));
  g.investedStreets = {};
  g.currentGameType = gameType;
  g.board = [];
  g.pots = anteTotal > 0 ? [{amount: anteTotal, eligible: actives.map((p) => p.uid)}] : [];
  g.bombPot = !!bombOn;
  g.aof = !!aofOn;
  g.tourLevel = S.settings.spinMode ? spinLevel(S) : 0;
  g.lastWinners = null;
  g.lastWinAmount = 0;
  g.lastAwards = [];
  g.allInReveal = false;
  g.earlyWin = false;
  g.rabbit = null;
  g.board2 = null;
  g.board3 = null;
  g.ritOffer = null;
  g.ritAgree = null;
  if (bombOn) {
    // Bomb pot: everyone antes, no preflop betting — straight to the flop.
    deck.pop();
    g.board = [deck.pop(), deck.pop(), deck.pop()];
    g.highestBet = 0;
    g.minRaise = bbAmt;
    g.phase = gameType === "Pineapple" ? "discard" : "flop";
    g.activeTurnUid = g.phase === "flop" ? firstAfterDealerIn(pl, g) : null;
    g.turnStartedAt = S.now;
    S.deck = deck;
    return;
  }
  // positions (index.html:9417-9429)
  const dIdx = Math.max(0, actives.findIndex((p) => p.uid === g.dealerUid));
  let sbP;
  let bbP;
  let utgIdx;
  if (actives.length === 2) {
    sbP = actives[dIdx];
    bbP = actives[(dIdx + 1) % 2];
    utgIdx = dIdx; // dealer/SB acts first heads-up preflop
  } else {
    sbP = actives[(dIdx + 1) % actives.length];
    bbP = actives[(dIdx + 2) % actives.length];
    utgIdx = (dIdx + 3) % actives.length;
  }
  const post = (p, amt, label) => { // index.html:9430-9435 — ASSIGNS bet (ante already potted)
    const pay = Math.min(amt, p.stack);
    p.stack = round2(p.stack - pay);
    p.bet = round2(pay);
    p.actionText = label;
  };
  post(sbP, sbAmt, "SB");
  post(bbP, bbAmt, "BB");
  if(S.tor&&S.tor.anteType==='bb'&&tourRow.ante>0){const pay=Math.min(bbP.stack,tourRow.ante);bbP.stack=round2(bbP.stack-pay);if(pay)g.pots.push({amount:pay,eligible:actives.map(p=>p.uid)});}
  let high = bbAmt;
  let minR = bbAmt;
  let firstUid = actives[utgIdx].uid;
  const utgP = actives[utgIdx];
  if (!S.settings.spinMode && S.settings.straddle && actives.length >= 3 && utgP && S.players[utgP.uid] && S.players[utgP.uid].straddleNext && utgP.stack > bbAmt * 2) {
    post(utgP, round2(bbAmt * 2), "Straddle");
    high = minR = round2(bbAmt * 2);
    firstUid = actives[(utgIdx + 1) % actives.length].uid;
  }
  g.highestBet = high;
  g.minRaise = minR;
  g.phase = "preflop";
  g.lastRiverAggressorUid = null;
  g.handN = (Number(g.handN) || 0) + 1; // hand counter — client keys the deal animation off it
  g.activeTurnUid = firstUid;
  g.turnStartedAt = S.now;
  S.deck = deck;
  OpponentModel.start(S);
  if(!pl[firstUid] || pl[firstUid].stack<=0 || bettingClosed(actives))afterAction(S,firstUid);
}

function firstAfterDealerIn(pl, g) {
  const acts = Object.values(pl).filter((p) => p.status === "active" && p.stack > 0).sort((a, b) => a.seatIndex - b.seatIndex);
  if (!acts.length) return null;
  const dealer = pl[g.dealerUid];
  const dSeat = dealer ? dealer.seatIndex : -1;
  const after = acts.filter((p) => p.seatIndex > dSeat).concat(acts.filter((p) => p.seatIndex <= dSeat));
  return after[0] ? after[0].uid : null;
}

// performAction port — index.html:9303-9379. Throws HttpsError on bad input.
function applyAction(S, actorUid, action, amount, auto) {
  const g = S.gameState;
  const pl = S.players;
  if (!BETTING.includes(g.phase)) throw new HttpsError("failed-precondition", "No betting now");
  if (g.activeTurnUid !== actorUid) throw new HttpsError("failed-precondition", "Not your turn");
  const p = pl[actorUid];
  if (!p || p.status !== "active") throw new HttpsError("failed-precondition", "You are not in the hand");
  const observedBefore={street:g.phase,board:(g.board||[]).map(c=>({...c})),stack:p.stack,bet:p.bet||0,highestBet:g.highestBet||0,call:Math.max(0,(g.highestBet||0)-(p.bet||0)),pot:(g.pots||[]).reduce((n,p)=>n+(p.amount||0),0)+Object.values(pl).reduce((n,p)=>n+(p.bet||0),0)};
  p.missed = auto ? (p.missed || 0) + 1 : 0;
  if (auto && p.missed >= 2 && !p.sitOut && !p.sitOutNext) {
    p.sitOutNext = true;
    p.sitAuto = true;
  }
  if (action === "fold") {
    p.status = "folded";
    p.actionText = "Fold";
    p.hasActed = true;
  } else if (action === "call") {
    const toCall = round2(Math.max(0, g.highestBet - (p.bet || 0)));
    const pay = Math.min(toCall, p.stack);
    p.stack = round2(p.stack - pay);
    p.bet = round2((p.bet || 0) + pay);
    p.actionText = pay > 0 ? (p.stack === 0 ? "All-in" : "Call") : "Check";
    p.hasActed = true;
  } else if (action === "raise") {
    const maxT = round2((p.bet || 0) + p.stack);
    let target = Math.min(round2(Number(amount) || 0), maxT);
    if ((g.currentGameType || "").startsWith("Omaha") && (g.currentGameType === 'Omaha 7' || S.settings.omahaPotLimit !== false)) {
      const toCallP = round2(Math.max(0, g.highestBet - (p.bet || 0)));
      const potNow = round2((g.pots || []).reduce((s, x) => s + x.amount, 0) + Object.values(pl).reduce((s, q) => s + (q.bet || 0), 0));
      target = Math.min(target, round2(g.highestBet + potNow + toCallP));
    }
    const minT = round2(g.highestBet + g.minRaise);
    if (target < minT) target = Math.min(minT, maxT);
    const add = round2(target - (p.bet || 0));
    if (add <= 0) throw new HttpsError("failed-precondition", "Raise too small");
    p.stack = round2(p.stack - add);
    p.bet = target;
    if (target > g.highestBet) {
      if (g.phase === "river") g.lastRiverAggressorUid = actorUid;
      g.minRaise = Math.max(g.minRaise, round2(target - g.highestBet));
      g.highestBet = target;
      Object.values(pl).forEach((q) => {
        if (q.uid !== actorUid && q.status === "active" && q.stack > 0) q.hasActed = false;
      });
    }
    p.actionText = p.stack === 0 ? "All-in" : "Raise";
    p.hasActed = true;
  } else {
    throw new HttpsError("invalid-argument", "Unknown action");
  }
  OpponentModel.action(S,actorUid,observedBefore);
  afterAction(S, actorUid);
}

// A covering player still owes a decision if another active seat has bet more.
function bettingClosed(actives) {
  const funded=actives.filter(p=>p.stack>0);
  return funded.length===0 || funded.length===1 && actives.every(p=>(p.bet||0)<=(funded[0].bet||0));
}
const runoutDelay=g=>g.phase==='preflop'?650:1300;
const cashRunoutsAllowed=S=>!S.tor&&!S.table.tournamentId&&!S.settings.spinMode&&S.gameState.currentGameType!=='Omaha 7';
// index.html:9352-9378 — fold-out check, then turn advance / round close.
function afterAction(S, actorUid) {
  const g = S.gameState;
  const pl = S.players;
  const actives = activesOf(pl);
  if (actives.length === 1) {
    finishEarlyWin(S, actives[0].uid);
    return;
  }
  const actorSeat = pl[actorUid] ? pl[actorUid].seatIndex : -1;
  const order = actives;
  const after = order.filter((q) => q.seatIndex > actorSeat).concat(order.filter((q) => q.seatIndex <= actorSeat && q.uid !== actorUid));
  const next = after.find((q) => q.stack > 0 && (!q.hasActed || (q.bet || 0) < g.highestBet));
  if (next && !bettingClosed(actives)) {
    g.activeTurnUid = next.uid;
    g.turnStartedAt = S.now;
    return;
  }
  g.activeTurnUid = null;
  // No response remains: return the unmatched part before publishing the
  // all-in snapshot, so every client sees the contested pot and real stacks.
  C.returnUncalledBet(g, pl);
  if (actives.length > 1 && actives.filter((q) => q.stack > 0).length < 2) {
    g.allInReveal = true;
    revealActiveHands(S);
    maybeOfferRit(S);
    g.turnStartedAt = S.now; // runout pacing stamp — pkTick advances streets
    return;
  }
  advancePhase(S);
}

// On all-in reveal / showdown the live hands go public (index.html §4.1).
function revealActiveHands(S) {
  activesOf(S.players).forEach((p) => {
    if (S.priv[p.uid]) p.cards = [...S.priv[p.uid]];
  });
}

// Each remaining board needs its own burn cards as well as community cards.
// Seven PLO6 seats consume 42 cards; a preflop double runout needs 16 more.
function canRunBoards(S, count) {
  const remaining = {0:8, 3:4, 4:2}[(S.gameState.board || []).length];
  return Number.isFinite(remaining) && (S.deck || []).length >= remaining * count;
}
// Run-it-twice offer — protocol §3.5. Only when both boards can be dealt.
function maybeOfferRit(S) {
  const g = S.gameState;
  if (!S.settings.runTwice || !cashRunoutsAllowed(S)) return;
  if ((g.board || []).length >= 5) return;
  if (!canRunBoards(S,2)) return;
  const acts = activesOf(S.players);
  if (acts.length < 2) return;
  g.ritOffer = {until: S.now + 8000, runs:S.settings.maxRuns===3 && canRunBoards(S,3) ? 3 : 2};
  g.ritAgree = {};
}
function resolveRitIfDue(S) {
  const g = S.gameState;
  if (!g.ritOffer) return false;
  const acts = activesOf(S.players);
  const votes = g.ritAgree || {};
  const allVoted = acts.every((p) => votes[p.uid] !== undefined);
  const declined = acts.some(p=>votes[p.uid]===false);
  if (cashRunoutsAllowed(S) && !declined && !allVoted && S.now < g.ritOffer.until) return false;
  const agreed = acts.length >= 2 && acts.every((p) => votes[p.uid] === true);
  const runs=g.ritOffer.runs===3?3:2;
  g.ritOffer = null;
  if (cashRunoutsAllowed(S) && agreed && canRunBoards(S,runs)) {
    g.board2 = [...(g.board || [])];
    if(runs===3)g.board3 = [...(g.board || [])];
  }
  return true;
}

// advancePhase port — index.html:9230-9283. One street per call.
function advancePhase(S) {
  const g = S.gameState;
  const pl = S.players;
  // Public action history only. Retain continued investment across streets
  // instead of treating a caller as a random fresh hand on every street.
  if (g.phase === 'flop' || g.phase === 'turn') {
    g.investedStreets = {...g.investedStreets};
    for (const p of activesOf(pl)) if ((p.bet || 0) > 0)
      g.investedStreets[p.uid] = (g.investedStreets[p.uid] || 0) + 1;
  }
  C.gatherBetsToPots(g, pl);
  g.highestBet = 0;
  g.minRaise = g.handBB || bbOf(S.settings);
  Object.values(pl).forEach((p) => {
    if (p.status === "active") {
      p.hasActed = false;
      if (p.actionText !== "All-in") p.actionText = "";
    }
  });
  const deck = S.deck;
  const dealExtraBoards = count => {
    for(const board of [g.board2,g.board3]){
      if(!board)continue;
      deck.pop();
      for(let i=0;i<count;i++)board.push(deck.pop());
    }
  };
  if (g.phase === "preflop") {
    deck.pop();
    g.board = [deck.pop(), deck.pop(), deck.pop()];
    dealExtraBoards(3);
    if (g.currentGameType === "Pineapple") {
      g.phase = "discard";
      g.activeTurnUid = null;
      g.turnStartedAt = S.now;
      if (g.allInReveal) autoDiscardAll(S); // no one can act in a runout
      return;
    }
    g.phase = "flop";
  } else if (g.phase === "flop") {
    deck.pop();
    g.board = [...g.board, deck.pop()];
    dealExtraBoards(1);
    g.phase = "turn";
  } else if (g.phase === "turn") {
    deck.pop();
    g.board = [...g.board, deck.pop()];
    dealExtraBoards(1);
    g.phase = "river";
  } else if (g.phase === "river") {
    runShowdown(S);
    return;
  } else {
    return;
  }
  const actors = activesOf(pl).filter((p) => p.stack > 0);
  if (actors.length < 2) {
    g.allInReveal = true;
    revealActiveHands(S);
    g.activeTurnUid = null;
    g.turnStartedAt = S.now; // pacing stamp for the next street
  } else {
    g.activeTurnUid = firstAfterDealerIn(pl, g);
    g.turnStartedAt = S.now;
  }
}

// Pineapple discard — index.html:9619-9662.
function applyDiscard(S, uid, index) {
  const g = S.gameState;
  const p = S.players[uid];
  if (g.phase !== "discard" || !p || p.status !== "active") return false;
  const hand = S.priv[uid] || [];
  if (hand.length !== 3 || index < 0 || index >= 3) return false;
  hand.splice(index, 1);
  S.priv[uid] = hand;
  p.cardCount = 2;
  p.actionText = "Discard";
  if (g.allInReveal || p.cards.length) p.cards = [...hand];
  const pending = activesOf(S.players).some((q) => (S.priv[q.uid] || []).length === 3);
  if (!pending) {
    g.phase = "flop";
    Object.values(S.players).forEach((q) => {
      if (q.status === "active") {
        q.hasActed = false;
        if (q.actionText !== "All-in") q.actionText = "";
      }
    });
    const actors = activesOf(S.players).filter((q) => q.stack > 0);
    if (actors.length < 2) {
      g.allInReveal = true;
      g.activeTurnUid = null;
      g.turnStartedAt = S.now;
    } else {
      g.activeTurnUid = firstAfterDealerIn(S.players, g);
      g.turnStartedAt = S.now;
    }
  }
  return true;
}
function autoDiscardAll(S) {
  activesOf(S.players).forEach((p) => {
    const hand = S.priv[p.uid] || [];
    if (hand.length === 3) applyDiscard(S, p.uid, p.isBot ? botDiscardIndex(hand, S.gameState.board || []) : crypto.randomInt(0, 3));
  });
}

// finishEarlyWin port — index.html:9074-9133. Uncalled bet FIRST, then pot.
function remainingRabbitCards(board, deck) {
  const burnsAndCommunity = {0:8, 3:4, 4:2}[board.length];
  if (!burnsAndCommunity || !Array.isArray(deck) || deck.length < burnsAndCommunity) return null;
  const remaining = deck.slice(-burnsAndCommunity).reverse();
  if (remaining.some(card => !card || card.val == null || card.suit == null)) return null;
  // Cards are dealt from the top, burning once before each street.
  if (board.length === 0) return [remaining[1],remaining[2],remaining[3],remaining[5],remaining[7]];
  return board.length === 3 ? [remaining[1],remaining[3]] : [remaining[1]];
}

function finishEarlyWin(S, winnerUid) {
  const g = S.gameState;
  const pl = S.players;
  const w = pl[winnerUid];
  const maxOther = Math.max(0, ...Object.values(pl).filter((p) => p.uid !== winnerUid).map((p) => p.bet || 0));
  if ((w.bet || 0) > maxOther) {
    const unc = round2((w.bet || 0) - maxOther);
    w.stack = round2(w.stack + unc);
    w.bet = maxOther;
  }
  C.gatherBetsToPots(g, pl);
  const pot = round2((g.pots || []).reduce((s, x) => s + x.amount, 0));
  const rakeFrac = S.table.tournamentId ? 0 : (Number(S.settings.rakePercent) || 0) / 100;
  const rake = (g.board || []).length > 0 ? round2(pot * rakeFrac) : 0; // no rake preflop
  w.stack = round2(w.stack + pot - rake);
  w.actionText = "WINNER";
  g.rabbit = remainingRabbitCards(g.board || [], S.deck);
  g.pots = [];
  g.phase = "showdown";
  g.activeTurnUid = null;
  g.earlyWin = true;
  g.allInReveal = false;
  g.ritOffer = null;
  g.lastWinAmount = round2(pot - rake);
  g.lastWinners = w.name;
  g.lastAwards = [{uid: winnerUid, name: w.name, amount: g.lastWinAmount}];
  g.showdownAt = S.now;
  settleAfterHand(S, rake, new Set([winnerUid]));
}

// runShowdown port — index.html:9134-9229 (+ RIT split per protocol §3.5).
function runShowdown(S) {
  const g = S.gameState;
  const pl = S.players;
  const mustRevealAll = !!g.allInReveal || activesOf(pl).some(p => p.stack === 0);
  const rakeFrac = S.table.tournamentId ? 0 : (Number(S.settings.rakePercent) || 0) / 100;
  const scoreOn = (board) => {
    const scores = {};
    activesOf(pl).forEach((p) => {
      scores[p.uid] = C.bestScoreFull(S.priv[p.uid] || [], board, g.currentGameType);
    });
    return scores;
  };
  const scoresByBoard=[g.board,...[g.board2,g.board3].filter(b=>b?.length===5)].map(scoreOn);
  let rakeTotal = 0;
  let winTotal = 0;
  const winnerUids = new Set();
  const awards = new Map();
  (g.pots || []).forEach((potObj, idx) => {
    // Single-eligible pot = uncalled over-bet returning to its owner: a
    // silent REFUND, never a "win" (it rendered like a split pot).
    if ((potObj.eligible || []).length === 1) {
      const uid0 = potObj.eligible[0];
      if (pl[uid0]) pl[uid0].stack = round2(pl[uid0].stack + potObj.amount);
      return;
    }
    let elig = potObj.eligible.filter((uid) => pl[uid] && pl[uid].status === "active");
    if (!elig.length) {
      // Every player who could contest this side pot has folded. These are
      // real chips someone put in — dropping the pot destroyed them (soak
      // caught a 12-chip pot vanishing this way). Award it to whoever is
      // still in the hand; if literally nobody is, return it to the players
      // who built it.
      const stillIn = activesOf(pl).map((p) => p.uid);
      elig = stillIn.length ? stillIn : (potObj.eligible || []).filter((uid) => pl[uid]);
      if (!elig.length) return; // those seats have left the table entirely
    }
    let amount = potObj.amount;
    if (idx === 0 && rakeFrac > 0) {
      const r = round2(amount * rakeFrac);
      rakeTotal = round2(rakeTotal + r);
      amount = round2(amount - r);
    }
    const award = (scores, part) => {
      let best = -1;
      let winners = [];
      elig.forEach((uid) => {
        const sc = scores[uid] || 0;
        if (sc > best) {
          best = sc;
          winners = [uid];
        } else if (sc === best) winners.push(uid);
      });
      const cents=Math.round(part*100),base=Math.floor(cents/winners.length),remainder=cents-base*winners.length;
      S.knockoutWinners ||= {};
      for(const eligible of potObj.eligible)S.knockoutWinners[eligible]=winners;
      winners.forEach((uid,i) => {
        const share=(base+(i<remainder?1:0))/100;
        pl[uid].stack = round2(pl[uid].stack + share);
        pl[uid].actionText = "WINNER";
        winnerUids.add(uid);
        awards.set(uid, round2((awards.get(uid) || 0) + share));
        winTotal = round2(winTotal + share);
      });
    };
    // Split integer cents once per side pot. Board one receives the first odd cent.
    const potCents=Math.round(amount*100),perBoard=Math.floor(potCents/scoresByBoard.length);
    scoresByBoard.forEach((scores,i)=>award(scores,(perBoard+(i<potCents%scoresByBoard.length?1:0))/100));
  });
  g.pots = [];
  g.phase = "showdown";
  g.activeTurnUid = null;
  g.earlyWin = false;
  g.allInReveal = false;
  g.ritOffer = null;
  g.lastWinAmount = winTotal;
  g.lastAwards = [...awards].map(([uid, amount]) => ({uid, name: pl[uid].name, amount}));
  g.lastWinners = [...winnerUids].map((uid) => pl[uid].name).join(", ");
  g.showdownAt = S.now;
  g.allInReveal = mustRevealAll;
  // A called river aggressor must table first. Other losing hands auto-muck;
  // pkReveal lets their owners voluntarily show after seeing the result.
  activesOf(pl).forEach(p => {
    p.mucked = !(mustRevealAll || winnerUids.has(p.uid) || p.reveal || p.uid === g.lastRiverAggressorUid);
    p.cards = p.mucked ? [] : [...(S.priv[p.uid] || [])];
  });
  OpponentModel.showdown(S);
  settleAfterHand(S, rakeTotal, winnerUids);
}

// Shared post-hand bookkeeping: busts, history, rake + gameLog effects.
// index.html:9096-9130 / :9192-9226.
function settleAfterHand(S, rake, winnerUids) {
  S.settledWinners = winnerUids;
  const g = S.gameState;
  const pl = S.players;
  Object.values(pl).forEach((p) => {
    if (p.stack <= 0 && (p.cardCount || 0) > 0 && !["busted", "out"].includes(p.status)) {
      p.status = "busted";
      p.bustedAt = S.now;
    }
  });
  const dealt = Object.values(pl).filter((p) => (p.cardCount || 0) > 0);
  const hist = {
    at: S.now,
    game: g.currentGameType,
    board: g.board || [],
    rake,
    amount: g.lastWinAmount,
    winners: g.lastWinners || "",
    ps: dealt.map(p => {
      const candidate=p.reveal && !p.cards?.length ? {...p,cards:S.priv[p.uid]} : p;
      const shown=playerView.visibleCards(candidate,g);
      return {n:p.name,c:shown.length?shown:null,cc:p.cardCount||0,w:winnerUids.has(p.uid),f:p.status==="folded"};
    }),
  };
  S.table.history = [...(S.table.history || []), hist].slice(-100);
  if(!S.tor)S.effects.push({type:'settlementHands',entries:dealt.filter(p=>!p.isBot).map(p=>({uid:p.uid,hands:1,tableName:S.raw?.name||S.settings.name||S.id,gameType:g.currentGameType||S.settings.pokerType||'poker'}))});
  if (rake > 0) {
    S.effects.push({type: "rake", rake, allocations: require('./pokerRake').allocateRake(rake,dealt)});
  }
}

// Bot policy port — index.html:10287-10306.
/* --------------------------- bot brain ---------------------------------
 * This used to be three coin flips that never looked at the cards: it called
 * any bet 82% of the time and called an ALL-IN half the time regardless of
 * what it held. On the felt that reads exactly as it played — paying off
 * shoves with high card. It is now the same brain the cash tables use:
 * a preflop hand tier, and postflop a Monte-Carlo equity against the live
 * opponent count weighed against the pot odds.
 * ---------------------------------------------------------------------- */
const RANK_V = {"2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9,
  "10": 10, "J": 11, "Q": 12, "K": 13, "A": 14};

// 0 = trash, 1 = playable, 2 = strong, 3 = premium. This evaluates the
// structure actually usable by the variant; extra Omaha copies are blockers,
// not extra pairs, and Pineapple can discard its weakest third card.
function preflopTier(cards) {
  if (!Array.isArray(cards) || cards.length < 2) return 0;
  if (cards.length === 3) {
    return Math.max(...C.getCombinations(cards, 2).map(preflopTier));
  }
  const vs = cards.map(c => RANK_V[c.val] || 0).sort((a, b) => b - a);
  if (cards.length === 2) {
    const suited = cards[0].suit === cards[1].suit;
    if (vs[0] === vs[1]) return vs[0] >= 10 ? 3 : 2;
    const gap = vs[0] - vs[1];
    if (vs[0] === 14 && vs[1] >= 12) return 3;
    if ((vs[0] >= 12 && vs[1] >= 10) || (vs[0] === 14 && suited)) return 2;
    if (vs[0] === 14 || (gap <= 1 && vs[1] >= 5) || (gap <= 3 && suited && vs[1] >= 4) ||
        (vs[0] >= 10 && vs[1] >= 8)) return 1;
    return 0;
  }
  const counts = {}, suits = {};
  cards.forEach(c => {
    const rank = RANK_V[c.val] || 0;
    counts[rank] = (counts[rank] || 0) + 1;
    (suits[c.suit] ||= []).push(rank);
  });
  const unique = [...new Set(vs)];
  const pairs = unique.filter(v => counts[v] >= 2);
  const usableSuits = Object.values(suits).filter(ranks => ranks.length >= 2);
  const nutSuits = usableSuits.filter(ranks => ranks.includes(14)).length;
  let connected = 0;
  for (let high = 5; high <= 14; high++) {
    const window = high === 5 ? [14, 2, 3, 4, 5] : [high-4, high-3, high-2, high-1, high];
    connected = Math.max(connected, window.filter(v => unique.includes(v)).length);
  }
  const pairValue = rank => rank === 14 ? 12 : rank >= 11 ? rank - 5 : rank >= 8 ? 4 : 2;
  const pairScores = pairs.map(pairValue).sort((a, b) => b - a);
  let quality = (pairScores[0] || 0) + (pairScores[1] || 0) * 0.5;
  quality += unique.filter(v => v >= 10).length * 1.25;
  quality += connected >= 4 ? 7 + (connected - 4) * 2 : connected === 3 ? 3 : 0;
  quality += Math.min(3, usableSuits.length) * 2 + nutSuits * 2;
  // A third/fourth copy removes set outs. More than two cards of one suit
  // remove flush outs. Neither should make a hand look more premium.
  quality -= Object.values(counts).reduce((n, count) => n + Math.max(0, count - 2) * 7, 0);
  quality -= Object.values(suits).reduce((n, ranks) => n + Math.max(0, ranks.length - 2) * 1.5, 0);
  const extraCards = Math.max(0, cards.length - 4);
  if (quality >= 21 + extraCards && (pairs.includes(14) || (connected >= 4 && nutSuits > 0))) return 3;
  if (quality >= 11 + extraCards * 0.5) return 2;
  if (quality >= 5 + extraCards * 0.5) return 1;
  return 0;
}

// Strength used to condition a *sampled* opponent range. Only the public
// street is inspected: never select a flop hand by how it happens to hit a
// subsequently sampled river. Draw bonuses are deliberately modest; the
// eventual showdown calculation still uses the exact unchanged evaluator.
function rangeHandStrength(cards, board, gameType) {
  if (board.length < 3) return preflopTier(cards) * 1e6 + cards.reduce((n,c) => n + (RANK_V[c.val] || 0), 0);
  const made = C.bestScoreFull(cards, board, gameType);
  if (board.length >= 5 || made >= 4000000) return made;
  const omaha = (gameType || '').startsWith('Omaha');
  const holeRanks = cards.map(c => RANK_V[c.val] || 0), boardRanks = board.map(c => RANK_V[c.val] || 0);
  let flushBonus = 0;
  for (const suit of C.SUITS) {
    const mine = cards.filter(c => c.suit === suit), publicCount = board.filter(c => c.suit === suit).length;
    const draw = omaha ? mine.length >= 2 && publicCount === 2 : mine.length > 0 && mine.length + publicCount === 4;
    if (draw) flushBonus = Math.max(flushBonus, mine.some(c => c.val === 'A') ? 1050000 : 750000);
  }
  const missing = new Set();
  const holePairs = omaha ? C.getCombinations(holeRanks, 2) : null;
  const boardPairs = omaha ? C.getCombinations(boardRanks, 2) : null;
  for (let high = 5; high <= 14; high++) {
    const run = high === 5 ? [14, 2, 3, 4, 5] : [high-4, high-3, high-2, high-1, high];
    if (omaha) {
      for (const h of holePairs) for (const b of boardPairs) {
        const four = new Set([...h, ...b]);
        if (four.size === 4 && [...four].every(v => run.includes(v))) missing.add(run.find(v => !four.has(v)));
      }
    } else {
      const all = new Set([...holeRanks, ...boardRanks]);
      const present = run.filter(v => all.has(v));
      if (present.length === 4 && holeRanks.some(v => run.includes(v) && !boardRanks.includes(v))) missing.add(run.find(v => !all.has(v)));
    }
  }
  const straightBonus = missing.size >= 2 ? 700000 : missing.size === 1 ? 350000 : 0;
  return made + Math.max(flushBonus, straightBonus) + Math.min(flushBonus, straightBonus) * 0.35;
}

function botDiscardIndex(cards, board) {
  if (!Array.isArray(cards) || cards.length !== 3) return 0;
  let best = -Infinity, discard = 0;
  for (let i = 0; i < 3; i++) {
    const kept = cards.filter((_, j) => j !== i);
    const strength = rangeHandStrength(kept, (board || []).slice(0, 3), 'NLH');
    if (strength > best) { best = strength; discard = i; }
  }
  return discard;
}

/* Monte-Carlo equity using own cards and public board only. Each opponent's
 * range is sampled on the CURRENT street. Rejected alternatives go straight
 * back into the unknown pool; they are hypotheses, not dead dealt cards.
 * This keeps a six-card multiway game from silently collapsing every range
 * to a single uniformly random hand just because candidates consumed a deck.
 */
function equityOf(myCards, board, oppCount, gameType, range, valuation) {
  try {
    if (valuation) valuation.callEquity = null;
    if (!myCards || !myCards.length) return null;
    const publicBoard = board || [];
    const opponents = Math.max(1, Math.floor(oppCount || 1));
    const allOpponents = Array.from({length:opponents}, (_, i) => i);
    const equityPots = valuation && Array.isArray(valuation.pots) ? valuation.pots : [];
    const potTotal = equityPots.reduce((sum, p) => sum + p.amount, 0);
    const separatePots = potTotal > 0 && equityPots.some(p => p.opponents.length < opponents);
    const omaha = (gameType || '').startsWith('Omaha');
    const iters = omaha ? 90 : 200;
    const ranges = Array.from({length:opponents}, (_, i) => Math.max(1, Math.min(6, Math.round((Array.isArray(range) ? range[i] : range) || 1))));
    const known = new Set([...myCards, ...publicBoard].map(c => c.id));
    const rest = C.pokerDeck().filter(c => !known.has(c.id));
    const missingBoard = Math.max(0, 5 - publicBoard.length);
    if (rest.length < myCards.length * opponents + missingBoard) return null;
    const sample = (pool, n) => {
      const copy = pool.slice();
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(rnd() * (copy.length - i));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, n);
    };
    const kept = (hand, fb) => gameType === 'Pineapple' && hand.length === 3
      ? hand.filter((_, j) => j !== botDiscardIndex(hand, fb.slice(0, 3))) : hand;
    // On the river neither our score nor a candidate's score can change.
    // Reuse them instead of evaluating the same Omaha combinations again.
    const riverScore = missingBoard === 0 ? C.bestScoreFull(kept(myCards, publicBoard), publicBoard, gameType) : null;
    let score = 0, potReturn = 0;
    for (let i = 0; i < iters; i++) {
      let pool = rest;
      const oppHands = [];
      const riverOppScores = [];
      for (let o = 0; o < opponents; o++) {
        const k = ranges[o];
        let chosen = null, strength = -Infinity;
        for (let c = 0; c < k; c++) {
          const candidate = sample(pool, myCards.length);
          const candidateStrength = k > 1 ? rangeHandStrength(candidate, publicBoard, gameType) : 0;
          if (candidateStrength > strength) { chosen = candidate; strength = candidateStrength; }
        }
        oppHands.push(chosen);
        riverOppScores.push(missingBoard === 0 && k > 1 && !(gameType === 'Pineapple' && chosen.length === 3) ? strength : null);
        const chosenIds = new Set(chosen.map(c => c.id));
        pool = pool.filter(c => !chosenIds.has(c.id));
      }
      const fb = [...publicBoard, ...sample(pool, missingBoard)];
      // Pineapple must discard on the flop. Do not give the simulation a
      // third playable hole card or choose its discard after seeing the river.
      const my = riverScore == null ? C.bestScoreFull(kept(myCards, fb), fb, gameType) : riverScore;
      const opponentScores = riverOppScores;
      const shareAgainst = eligible => {
        let ties = 1;
        for (const o of eligible) {
          if (opponentScores[o] == null) opponentScores[o] = C.bestScoreFull(kept(oppHands[o], fb), fb, gameType);
          if (opponentScores[o] > my) return 0;
          if (opponentScores[o] === my) ties++;
        }
        return 1 / ties;
      };
      score += shareAgainst(allOpponents);
      // A player can lose a small main pot and still win the large side pot.
      // Price each eligible pool with the SAME sampled hands and runout.
      if (separatePots) for (const p of equityPots) potReturn += p.amount * shareAgainst(p.opponents);
    }
    if (valuation) valuation.callEquity = separatePots ? potReturn / (potTotal * iters) : score / iters;
    return score / iters;
  } catch (e) {
    return null;
  }
}

/* Range size reflects the wager relative to the pot BEFORE that wager.
 * potNow already includes the outstanding bet, so dividing by potNow would
 * mislabel a pot-sized bet as a half-pot bet and underweight strong ranges. */
const GOD_FLOOR = 0.20;
function rangeFacing(toCall, potNow, bb) {
  if (toCall <= 0) return 1;
  const ratio = toCall / Math.max(bb, potNow - toCall);
  if (ratio >= 1.0) return 4;
  if (ratio >= 0.6) return 3;
  if (ratio >= 0.3) return 2;
  return 1;
}


/* GOD GUARD — equity against the cards the opponents are ACTUALLY holding.
   Used on bots-only tables and nowhere else: a bot must never see a human's
   cards. And it is used in one direction only — to REFUSE a commitment that
   is genuinely hopeless. It never makes a bot bet more, call more, or bluff
   better. Its whole job is that nobody watching ever sees a stack go in
   drawing dead and then get there on the river. */
function trueEquityVs(mine, oppHands, board, gameType) {
  try {
    if (!mine || !mine.length || !oppHands.length) return null;
    const beat = (fb) => {
      const my = C.bestScoreFull(mine, fb, gameType);
      let best = my; let ties = 1; let beaten = false;
      for (const h of oppHands) {
        const sc = C.bestScoreFull(h, fb, gameType);
        if (sc > best) { best = sc; beaten = true; break; }
        if (sc === best) ties++;
      }
      return beaten ? 0 : 1 / ties;
    };
    if ((board || []).length >= 5) return beat(board);
    const known = new Set([...mine, ...(board || []), ...oppHands.flat()].map((c) => c.id));
    const rest = C.pokerDeck().filter((c) => !known.has(c.id));
    const iters = 150;
    let win = 0;
    for (let i = 0; i < iters; i++) {
      const d = rest.slice();
      for (let x = d.length - 1; x > 0; x--) {
        const j = Math.floor(rnd() * (x + 1));
        [d[x], d[j]] = [d[j], d[x]];
      }
      const fb = [...(board || [])];
      while (fb.length < 5) fb.push(d.pop());
      win += beat(fb);
    }
    return win / iters;
  } catch (e) {
    return null;
  }
}

/* Does the hand have a body? A stack must never go in on a hand that is
   neither made nor drawing — client parity (index.html botHandBody). */
function handBody(cards, board, gameType) {
  try {
    if (!cards || !cards.length || !board || board.length < 3) return {made: 3, outs: 0};
    const RV = {"2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13, A: 14};
    const sc = C.bestScoreFull(cards, board, gameType);
    // Which pair, and is it even mine? A three on A-K-3 is a pair and it is
    // worth nothing. 3 = two pair or better, 2 = top pair / overpair,
    // 1 = second pair or worse, 0 = nothing, or a pair sitting on the board.
    let made;
    if (sc >= 2000000) {
      made = 3;
    } else if (sc >= 1000000) {
      const pairRank = Math.floor((sc - 1000000) / 10000);
      const mine = cards.map((c) => RV[c.val] || 0);
      const topBoard = Math.max.apply(null, (board || []).map((c) => RV[c.val] || 0));
      made = !mine.includes(pairRank) ? 0 : pairRank >= topBoard ? 2 : 1;
    } else {
      made = 0;
    }
    // A shared board pair is not a second independently made pair. KQ on
    // Q-T-T is top pair with a shared pair, not a hand to build a huge pot.
    // Omaha keeps its exact-two-hole-card evaluator and existing classification.
    let sharedPair = false;
    if (!(gameType || '').startsWith('Omaha') && sc >= 2000000 && sc < 4000000) {
      const counts = {};
      for (const c of board) { const rank=RV[c.val]||0; counts[rank]=(counts[rank]||0)+1; }
      if (sc < 3000000) {
        const high=Math.floor((sc-2000000)/10000), low=Math.floor((sc-2000000-high*10000)/100);
        const privatePairs=[high,low].filter(rank=>(counts[rank]||0)<2);
        sharedPair=privatePairs.length<2;
        if(sharedPair)made=privatePairs.length ? (Math.max(...privatePairs)>=Math.max(...board.map(c=>RV[c.val]||0))?2:1) : 0;
      } else {
        const tripRank=Math.floor((sc-3000000)/10000);
        if((counts[tripRank]||0)>=3)made=0;
      }
    }
    if (board.length >= 5) return {made, outs: 0, sharedPair};
    const known = new Set([...board, ...cards].map((c) => c.id));
    let outs = 0;
    C.pokerDeck().filter((c) => !known.has(c.id)).forEach((c) => {
      if (C.bestScoreFull(cards, [...board, c], gameType) >= 4000000) outs++;
    });
    return {made, outs, sharedPair};
  } catch (e) {
    return {made: 0, outs: 0};
  }
}

// Only chips this player can win belong in the price of a call. A short
// stack cannot count an opponent's unmatched overbet or an ineligible side pot.
function botCallPrice(g, players, b, includePots = false) {
  const toCall = round2(Math.max(0, (g.highestBet || 0) - (b.bet || 0)));
  const cost = Math.min(toCall, b.stack || 0);
  const cap = round2((b.bet || 0) + cost);
  const settled = (g.pots || []).reduce((sum, p) =>
    sum + (!Array.isArray(p.eligible) || p.eligible.includes(b.uid) ? Number(p.amount) || 0 : 0), 0);
  const wagers = Object.values(players).reduce((sum, p) => sum + Math.min(Number(p.bet) || 0, cap), 0);
  const pot = round2(settled + wagers);
  const result = {cost, pot, odds: cost > 0 ? cost / (pot + cost) : 0};
  if (includePots) {
    const opponents = activesOf(players).filter(p => p.uid !== b.uid);
    const all = opponents.map((_, i) => i);
    const pots = (g.pots || []).filter(p => !Array.isArray(p.eligible) || p.eligible.includes(b.uid))
      .map(p => ({amount:Number(p.amount)||0, opponents:Array.isArray(p.eligible)
        ? all.filter(i => p.eligible.includes(opponents[i].uid)) : all}));
    const bets = Object.values(players).map(p => p.uid === b.uid ? cap : Math.min(Number(p.bet)||0,cap));
    const levels = [...new Set(bets.filter(n => n > 0))].sort((a,b) => a-b);
    let previous = 0;
    for (const level of levels) {
      const amount = round2((level-previous)*bets.filter(n => n >= level).length);
      // Still-funded players may answer the wager; an already all-in player
      // cannot contest a later side bet above their current contribution.
      const eligible = all.filter(i => (Number(opponents[i].bet)||0)+(Number(opponents[i].stack)||0) >= level);
      pots.push({amount, opponents:eligible});
      previous = level;
    }
    result.equityPots = pots.filter(p => p.amount > 0);
  }
  return result;
}

function botAction(S, uid) {
  delete S.botDecisionDebug;
  const move=botActionCore(S,uid);
  if(!S.botDecisionDebug){
    const g=S.gameState,b=S.players[uid],cards=S.priv?.[uid]||b.cards||[],gt=g.currentGameType||S.settings.baseGameType||'NLH',price=botCallPrice(g,S.players,b,true);
    try {
      const core={score:C.bestScoreFull,deck:C.pokerDeck(),random:rnd,preflop:preflopTier,discard:botDiscardIndex};
      const ranges=activesOf(S.players).filter(p=>p.uid!==uid).map(p=>RangeModel.buildRange({uid:p.uid,hero:cards,board:g.board||[],gameType:gt,history:g.publicActions||[],model:S.publicModels?.[p.uid]||{},holeCount:cards.length},core));
      const ev=RangeModel.equity({hero:cards,board:g.board||[],gameType:gt,pots:price.equityPots},ranges,core);
      S.botDecisionDebug={actorUid:uid,version:1,street:g.phase,handClass:['air','playable','strong','premium'][preflopTier(cards)],equity:ev.equity,callEquity:ev.callEquity,requiredEquity:price.odds,action:move.action,frequencies:null,reason:'preflop-policy-preserved',method:ev.method,samples:ev.samples,ranges:ranges.map(r=>({uid:r.uid,categories:r.categories,combos:r.combos.length,exact:r.exact}))};
    }catch(error){S.botDecisionDebug={actorUid:uid,version:1,street:g.phase,handClass:'unknown',equity:null,requiredEquity:price.odds,action:move.action,frequencies:null,reason:'preflop-diagnostic-unavailable'};}
  }
  return move;
}

function botActionCore(S, uid) {
  const g = S.gameState;
  const b = S.players[uid];
  const cards = (S.priv && S.priv[uid]) || b.cards || [];
  const bb = g.handBB || blindsOf(S).bb;
  const toCall = round2(Math.max(0, g.highestBet - (b.bet || 0)));
  const stack = b.stack || 0;
  const potNow = round2((g.pots || []).reduce((s, p) => s + (p.amount || 0), 0) +
      Object.values(S.players).reduce((s, p) => s + (p.bet || 0), 0));
  const oppN = Math.max(1, activesOf(S.players).filter((p) => p.uid !== uid).length);
  const snap = (x) => Math.max(bb, Math.round(x / bb) * bb);
  const gt = g.currentGameType || S.settings.baseGameType || 'NLH';
  const maxRaise = Math.min(round2(stack + (b.bet || 0)),
    gt.startsWith('Omaha') && (gt === 'Omaha 7' || S.settings.omahaPotLimit !== false) ? round2(g.highestBet + potNow + toCall) : Infinity);
  const raiseTo = (x) => round2(Math.min(Math.max(snap(x), round2(g.highestBet + (g.minRaise || bb))), maxRaise));
  const style=b.botStyle||['tight','balanced','aggressive'][Array.from(uid).reduce((n,c)=>n+c.charCodeAt(0),0)%3];
  const r=Math.min(.999,rnd()/(style==='aggressive'?1.35:style==='tight'?.75:1));
  const price = botCallPrice(g, S.players, b, true);
  const valuation = {pots:price.equityPots};
  const callCost=price.cost,actualOdds=price.odds;
  if(g.phase==='preflop' && cards.length && toCall>0 && actualOdds<=.025){
    const cheapEquity=equityOf(cards,g.board||[],oppN,gt,rangeFacing(toCall,potNow,bb),valuation);
    if(cheapEquity!=null&&valuation.callEquity>=actualOdds)return{action:'call'};
  }
  if (g.phase === "preflop") {
    const tier = preflopTier(cards);
    // Large commitments are an equity/price decision, not a fixed chance to
    // call with a broad hand label. Includes short stacks facing an overbet.
    if (toCall > 0 && (callCost >= stack * .35 || toCall >= bb * 10)) {
      const preEquity = equityOf(cards, [], oppN, gt, Math.max(2, rangeFacing(toCall, potNow, bb)),valuation);
      return preEquity != null && valuation.callEquity > actualOdds + .035 ? {action:'call'} : {action:'fold'};
    }
    // Open first-in rather than limp most playable hands. Marginal opens
    // require late position; premium hands are not dependent on position.
    const seats = Object.values(S.players).filter(p => p.status === 'active' || p.status === 'folded').sort((a,b)=>a.seatIndex-b.seatIndex);
    const button = seats.findIndex(p => p.uid === g.dealerUid);
    const cutoff = seats.length > 2 && button >= 0 ? seats[(button + seats.length - 1) % seats.length].uid : null;
    const late = g.dealerUid === uid || cutoff === uid || seats.length === 2;
    if (g.highestBet <= bb && !Object.values(S.players).some(p => p.uid !== uid && p.status === 'active' && p.hasActed && p.bet > 0) && tier > 0 && (tier >= 2 || late) && r < (tier >= 2 ? .85 : .5))
      return {action:'raise',amount:raiseTo(bb * (late ? 2.5 : 3))};
    const isPair = cards.length === 2 && cards[0].val === cards[1].val;
    if (isPair && toCall > bb && tier < 3) {
      // Set-mining needs chips left to win after the call. Our own deep stack
      // cannot justify paying eight blinds against an almost all-in opponent.
      const behind = Math.max(0, ...activesOf(S.players).filter(p => p.uid !== uid)
        .map(p => Math.min(stack - callCost, p.stack || 0)));
      if (callCost <= Math.min(stack * .07, behind / 15)) return {action:'call'};
      const pairEquity = equityOf(cards, [], oppN, gt, Math.max(2, rangeFacing(toCall, potNow, bb)),valuation);
      return pairEquity != null && valuation.callEquity > actualOdds + .035 ? {action:'call'} : {action:'fold'};
    }
    if (tier === 0) return toCall <= 0 ? {action: "call"} : {action: "fold"};
    if (tier === 1) {
      if (toCall <= 0) return r < 0.12 ? {action: "raise", amount: raiseTo(bb * 2.5)} : {action: "call"};
      if (toCall > stack * 0.3) return {action: "fold"};
      if (toCall <= bb * 2.5) return r < 0.75 ? {action: "call"} : {action: "fold"};
      return r < 0.12 ? {action: "call"} : {action: "fold"};
    }
    if (tier === 2) {
      if (stack <= bb * 12 && toCall >= stack * 0.35) return r < 0.55 ? {action: "call"} : {action: "fold"};
      if (toCall > stack * 0.35) return r < 0.1 ? {action: "call"} : {action: "fold"};
      if (toCall <= 0) return r < 0.45 ? {action: "raise", amount: raiseTo(bb * (2.5 + r))} : {action: "call"};
      if (toCall > bb * 3.5) return r < 0.55 ? {action: "call"} : {action: "fold"};
      return r < 0.3 ? {action: "raise", amount: raiseTo((g.highestBet || bb) * 3)} : {action: "call"};
    }
    if (stack <= bb * 12) return {action: "raise", amount: raiseTo(stack + (b.bet || 0))};
    if (toCall <= 0) return r < 0.8 ? {action: "raise", amount: raiseTo(bb * (2.8 + r))} : {action: "call"};
    return r < 0.7 ? {action: "raise", amount: raiseTo((g.highestBet || bb) * (2.7 + r * 0.8))} : {action: "call"};
  }

  const opponents=activesOf(S.players).filter(p=>p.uid!==uid).map(p=>({uid:p.uid,stack:p.stack||0,bet:p.bet||0,seatIndex:p.seatIndex,position:g.dealerUid===p.uid?'late':'early'}));
  try {
    const result=RangeModel.decide({uid,hero:cards,board:g.board||[],gameType:gt,opponents,history:g.publicActions||[],models:S.publicModels||{},price,pots:price.equityPots,stack,bet:b.bet||0,highestBet:g.highestBet||0,minRaise:g.minRaise||bb,bb,pot:potNow,maxRaise},
      {score:C.bestScoreFull,deck:C.pokerDeck(),random:rnd,decisionRandom:r,decisionScale:style==='aggressive'?1.35:style==='tight'?.75:1,preflop:preflopTier,discard:botDiscardIndex});
    S.botDecisionDebug={...result.debug,actorUid:uid};
    // The god guard only exists on explicitly isolated all-bot demonstrations.
    // Its historical protection remains separate from ordinary range decisions.
    const botsOnly=Object.values(S.players).every(p=>p.isBot);
    const guardOn=botsOnly&&S.settings.demoOnly===true&&S.settings.botGodGuard===true&&(!S.tor||S.tor.demoOnly===true&&Object.values(S.tor.players).every(p=>p.isBot));
    if(guardOn&&callCost>=stack*.35&&result.action!=='fold'){
      const opps=activesOf(S.players).filter(p=>p.uid!==uid).map(p=>(S.priv||{})[p.uid]||[]).filter(c=>c.length===cards.length);
      const real=opps.length?trueEquityVs(cards,opps,g.board||[],gt):null;
      if(real!=null&&real<GOD_FLOOR){S.botDecisionDebug.action='fold';S.botDecisionDebug.reason='isolated-demo-guard';return{action:'fold'};}
    }
    // Sizing is priced off the POT and capped by the existing variant limit.
    return{action:result.action,...(result.amount==null?{}:{amount:result.amount})};
  } catch(error) {
    S.botDecisionDebug={actorUid:uid,version:1,street:g.phase,handClass:'unknown',equity:null,requiredEquity:actualOdds,action:toCall>0?'fold':'call',frequencies:{fold:toCall>0?1:0,call:toCall>0?0:1,raise:0},reason:'range-unavailable'};
    return{action:toCall>0?'fold':'call'};
  }
}

/* ============================ Firestore plumbing ============================ */

const tRef = (id) => db().collection("tables").doc(id);
const privRef = (id, sub) => tRef(id).collection("priv").doc(sub);

async function loadState(tx, id, opts) {
  require("./pokerSecurity").requirePokerAvailable();
  A.key(id);
  const snap = await tx.get(tRef(id));
  if (!snap.exists && opts?.allowMissing) return null;
  if (!snap.exists) throw new HttpsError("not-found", "Table not found");
  const t = snap.data();
  if(t.authorityVersion!==2 || !t.settings?.serverEngine)throw new HttpsError('failed-precondition','Open a protected table from the lobby');
  if(opts?.skipUndueAt!=null&&!tickMayAdvance(t,opts.skipUndueAt))return null;
  const cardUids=opts?.withCards?Object.keys(t.players||{}).filter(uid=>(t.players[uid].cardCount||0)>0):[];
  const modelUids=opts?.withCards?Object.keys(t.players||{}):[];
  const refs=[...(t.tournamentId?[db().doc('tournaments/'+A.key(t.tournamentId))]:[]),...(opts?.withCards?[privRef(id,'_engine'),...cardUids.map(uid=>privRef(id,uid)),...modelUids.map(uid=>db().doc('_pkOpponentModels/'+crypto.createHash('sha256').update(JSON.stringify([t.clubId,uid])).digest('hex')))]:[])];
  const related=refs.length?await tx.getAll(...refs):[];
  let offset=0,tor=null;
  if(t.tournamentId){const ts=related[offset++];if(!ts.exists||ts.data().authorityVersion!==2||ts.data().clubId!==(t.clubId||'main'))throw new HttpsError('failed-precondition','Tournament authority missing');tor={...ts.data(),id:t.tournamentId};}
  const S = {
    id, tor,
    settings: t.settings || {},
    players: clonePlayers(t.players || {}),
    gameState: {...(t.gameState || {})},
    table: {handCount: t.handCount, history: t.history, spin: t.spin, spinStartAt: t.spinStartAt, spinDone: t.spinDone, spinWinner: t.spinWinner, tournamentId: t.tournamentId || null, clubId: t.clubId || "main", leftStacks: t.leftStacks || {}},
    raw: t,
    priv: {},
    deck: null,
    now: Math.max(Date.now(),(t.gameState?.turnStartedAt||0)+1),
    effects: [],
  };
  if (opts && opts.withCards) {
    const engSnap=related[offset++];
    S.deck=engSnap.exists?(engSnap.data().deck||[]):[];
    cardUids.forEach(uid=>{const snap=related[offset++];S.priv[uid]=snap.exists?(snap.data().cards||[]):[];});
  }
  S.publicModels={};
  if(opts?.withCards)modelUids.forEach(uid=>{const snap=related[offset++];if(snap?.exists)S.publicModels[uid]=snap.data();});
  S._deckBefore=JSON.stringify(S.deck);S._privBefore=JSON.stringify(S.priv);
  S.namesChanged=renameGenericBots(S.players,S.tor?.players);
  if(S.namesChanged&&S.tor)S.torDirty=true;
  if(t.pendingSettings&&!t.closeRequested&&!t.tournamentId&&!t.settings.spinMode&&A.idle(t)){
    S.settings={...S.settings,...t.pendingSettings.settings};S.settingsChanged=true;
  }
  return S;
}

async function commitState(tx, S, extraTop) {
  Tours.settleHand(S);
  const write=await prepareLedger(db(),tx,S.table.clubId,S.effects,S.id,S.now);
  S.gameState.__seq=(S.raw.gameState?.__seq||0)+1;
  write();S.effects=[];
  require('./handArchive').write(tx,db(),S);
  for(const uid of S.modelsDirty||[])tx.set(db().doc('_pkOpponentModels/'+crypto.createHash('sha256').update(JSON.stringify([S.table.clubId,uid])).digest('hex')),{...S.publicModels[uid],updatedAt:S.now});
  if(S.botDecisionDebug)tx.set(db().doc('_pkBotDecisions/'+S.id+'_'+(S.gameState.__seq%256)),{...S.botDecisionDebug,tableId:S.id,clubId:S.table.clubId,handN:S.gameState.handN||0,at:S.now});
  if(S.botRotation)tx.set(db().collection("_pkAudit").doc(),S.botRotation);
  for(const audit of S.lineupAudits||[])tx.set(db().collection("_pkAudit").doc(),audit);
  for(const uid of S.privateDeletes||[])tx.delete(privRef(S.id,uid));
  if(S.torDirty)require('./tournamentPublicView').write(tx,db(),S.tor.id,S.tor);
  const top = {
    players: S.players,
    gameState: S.gameState,
    ...(S.settingsChanged?{settings:S.settings,pendingSettings:null,settingsUpdatedAt:S.now}:{}),
    ...(S.table.history !== S.raw.history ? {history: S.table.history} : {}),
    ...(S.table.handCount !== S.raw.handCount ? {handCount: S.table.handCount} : {}),
    ...(extraTop || {}),
  };
  Object.entries(S.leftWrites || {}).forEach(([uid, v]) => {
    top[`leftStacks.${uid}`] = v;
  });
  // This document is subscribed to by existing clients. Apply the same card
  // visibility rules here as in action receipts before publishing a snapshot.
  top.players=Object.fromEntries(Object.entries(top.players).map(([key,seat])=>
    [key,{...seat,cards:playerView.visibleCards(seat,top.gameState)}]));
  if ('rabbit' in top.gameState) top.gameState={...top.gameState,rabbit:playerView.rabbitCards(top.gameState)};
  tx.update(tRef(S.id), top);
  if (S.deck !== null && JSON.stringify(S.deck)!==S._deckBefore) tx.set(privRef(S.id, "_engine"), {deck: S.deck});
  Object.entries(S.priv).filter(([uid,cards])=>JSON.stringify(cards)!==JSON.stringify(JSON.parse(S._privBefore||'{}')[uid])).forEach(([uid, cards]) => {
    tx.set(privRef(S.id, uid), {cards});
  });

  // Internal engine result. Player callables filter this through pokerPlayerView.
  const publicUpdate = {...top};
  if (Object.keys(S.leftWrites || {}).length) {
    publicUpdate.leftStacks = {...(S.raw.leftStacks || {}), ...S.leftWrites};
    for (const uid of Object.keys(S.leftWrites)) delete publicUpdate[`leftStacks.${uid}`];
  }
  return publicUpdate;
}

async function runEffects(S) {
  if(S.effects.length)throw new Error('Uncommitted financial effects');
}

/* ============================ tick orchestration ============================ */

const BOT_CONTROL_WINDOW_MS = 5000;
function claimedBotDeadline(g, player) {
  const control = player.manualControl;
  if (control?.handN === g.handN && control?.turnStartedAt === g.turnStartedAt && Number.isFinite(control?.until)) return control.until;
}

function botActionDeadline(g, player) {
  const heldUntil = claimedBotDeadline(g, player);
  if (heldUntil !== undefined) return heldUntil;
  // Every viewer, scheduler and transaction retry uses the same delay for this turn.
  const turn = JSON.stringify([player.uid, g.handN, g.phase, g.turnStartedAt]);
  const extraSeconds = crypto.createHash('sha256').update(turn).digest().readUInt32BE(0) % 3;
  return g.turnStartedAt + BOT_CONTROL_WINDOW_MS + extraSeconds * 1000;
}

// Avoid locking the table and loading private cards while a player is still
// thinking. Recheck inside the transaction so racing viewers cannot act early.
function humanDecisionLimit(actor, g, settings, now) {
  if(actor.sitOut)return 1500;
  const normal=(Number(settings?.actionTime)||30)*1000+1000;
  if(actor.timeBankHand===g.handN && actor.timeBankTurn!=null && actor.timeBankTurn===g.turnStartedAt)return normal+15000;
  return actor.lastSeen && now-actor.lastSeen>20000 ? 9000 : normal;
}
function tickMayAdvance(t,now){
  const g=t.gameState||{},pl=t.players||{},elapsed=now-(g.turnStartedAt||0);
  if(BETTING.includes(g.phase)){
    if(g.allInReveal)return g.ritOffer ? !!t.tournamentId || !!t.settings?.spinMode || now>=g.ritOffer.until ||
      activesOf(pl).some(p=>g.ritAgree?.[p.uid]===false) || activesOf(pl).every(p=>g.ritAgree?.[p.uid]===true) : elapsed>=runoutDelay(g);
    const actor=pl[g.activeTurnUid];if(!actor||actor.status!=='active')return true;
    if(actor.isBot)return now>=botActionDeadline(g,actor);
    return elapsed>humanDecisionLimit(actor,g,t.settings,now);
  }
  if(g.phase==='dc_selection')return elapsed>(pl[g.dcUid]?.isBot?2200:25000);
  if(g.phase==='discard')return elapsed>(Object.values(pl).some(p=>p.isBot&&p.status==='active'&&p.cardCount===3)?1600:25000);
  return true;
}

function changeCashBotSeat(S, old, replace, buy, history) {
  const pl=S.players, g=S.gameState, now=S.now, sponsor=A.payee(old);
  const newUid='bot_'+crypto.createHash('sha256').update(S.id+':'+old.uid+':'+now).digest('hex').slice(0,24);
  const others=Object.values(pl).filter(p=>p.uid!==old.uid).map(p=>p.name);
  const past=[...history,old.name].slice(-20);
  removeSeat(S,old.uid,false);delete S.priv[old.uid];S.privateDeletes=[...(S.privateDeletes||[]),old.uid];
  if(replace){
    const name=botName(newUid,[...others,...past],{tableNames:others});
    pl[newUid]={uid:newUid,name,isBot:true,...botSession(newUid,now),fundingUid:sponsor,botStyle:['tight','balanced','aggressive'][crypto.createHash('sha256').update(newUid).digest()[0]%3],seatIndex:old.seatIndex,stack:buy,buyTotal:buy,bet:0,status:'active',cards:[],cardCount:0,hasActed:false,actionText:'',avatarSeed:newUid,lastSeen:now};
    S.effects.push({type:'credit',uid:sponsor,amount:-buy});
  }
  if(g.dealerUid===old.uid){
    const active=Object.values(pl).filter(p=>p.stack>0&&!p.sitOut).sort((a,b)=>a.seatIndex-b.seatIndex);
    g.dealerUid=replace?newUid:active.filter(p=>p.seatIndex<old.seatIndex).at(-1)?.uid||active.at(-1)?.uid||null;
  }
  if(replace){if(g.dcUid===old.uid)g.dcUid=newUid;if(g.dcAnchor===old.uid)g.dcAnchor=newUid;}
  return {joined:replace?newUid:null,history:past,rotationKey:newUid};
}

async function applyFixedLineup(S, fundedBalance, extraTop) {
  if (!fixedCashLineup(S.settings,S.tor) || S.tor || S.settings.spinMode || S.raw.closeRequested || !A.idle(S.raw) ||
      (S.gameState.phase==='showdown' && S.now-S.gameState.showdownAt<showdownDelay(S.gameState))) return false;
  let changed=false;
  for (const seat of Object.values(S.players)) {
    if (!seat.isBot) continue;
    const request=seat.lineupRequest;
    if (request) {
      const replace=request.action==='replace', sponsor=A.payee(seat);
      const refund=round2(seat.stack+(seat.bet||0)+(seat.pendingTopUp||0));
      const buy=replace?cashBotBuyIn(S.settings,blindsOf(S).bb):0;
      const audit={action:'fixed-bot-seat',tableId:S.id,clubId:S.table.clubId,targetUid:seat.uid,at:S.now,requestId:request.id};
      const balance=await fundedBalance(sponsor);
      const missingAccount=!Number.isFinite(balance);
      if ((!missingAccount || (!replace && refund===0)) && (!replace || balance+refund>=buy)) {
        const change=changeCashBotSeat(S,seat,replace,buy,extraTop.botNameHistory||S.raw.botNameHistory||[]);
        extraTop.botNameHistory=change.history;
        Object.assign(audit,{status:'completed',joined:change.joined,buy,refund,fundingUid:sponsor});
      } else {
        delete seat.lineupRequest;
        seat.lineupError=missingAccount?'Funding account missing':'Insufficient funds for replacement';
        audit.status=missingAccount?'missing-account':'insufficient-funds';
      }
      (S.lineupAudits ||= []).push(audit);
      changed=true;
    }
    if (S.players[seat.uid] && seat.stack===0 && !seat.pendingTopUp &&
        (seat.status!=='sitout' || !seat.sitOut)) {
      seat.status='sitout';seat.sitOut=true;seat.sitOutNext=false;seat.sitAuto=false;
      seat.sitOutAt=S.now;changed=true;
    }
  }
  return changed;
}

function removeQueuedManagerSeats(S) {
  const g=S.gameState;
  if (S.tor || S.settings.spinMode || !A.idle(S.raw) ||
      (g.phase==='showdown' && S.now-(g.showdownAt||0)<showdownDelay(g))) return false;
  let removed=false;
  for (const seat of Object.values(S.players)) {
    if (!seat.managerRemoval) continue;
    removeSeat(S,seat.uid,false);
    delete S.priv[seat.uid];
    (S.privateDeletes ||= []).push(seat.uid);
    removed=true;
  }
  return removed;
}

function availableBotFunding(S,tx) {
  const balances=new Map();
  return async sponsor=>{
    if(!balances.has(sponsor)){
      const account=await tx.get(db().doc(`memberships/${sponsor}_${S.table.clubId}`));
      balances.set(sponsor,account.exists && Number.isFinite(account.data().balance)?account.data().balance:-Infinity);
    }
    return round2(balances.get(sponsor)+S.effects.filter(e=>e.type==='credit'&&e.uid===sponsor).reduce((n,e)=>n+e.amount,0));
  };
}

// Everything time-driven lives here: timeouts, bots, runouts, next hands,
// spin arming/resolution, seat reaping. Viewer requests and the background
// driver share the same timing checks and atomic transaction.
async function tickTable(id, testNow) {
  // Cheap pre-check without a transaction: bail when clearly nothing is due.
  const pre = await tRef(id).get();
  if (!pre.exists) return {};
  const t0 = pre.data();
  if (t0.authorityVersion!==2) return {};
  if (!((t0.settings || {}).serverEngine)) return {};
  if(!tickMayAdvance(t0,testNow??Date.now()))return {};
  let spinPayout = null;
  let S = null;
  await db().runTransaction(async (tx) => {
    spinPayout = null;
    S = await loadState(tx, id, {withCards: true, allowMissing: true, skipUndueAt:testNow??Date.now()});
    if (!S) return;
    if(testNow!=null)S.now=testNow;
    if (S.raw.closeRequested && A.idle(S.raw) && (S.gameState.phase !== 'showdown' || S.now - (S.gameState.showdownAt || 0) >= showdownDelay(S.gameState))) {
      await require('./pokerTableLifecycle').closeTable(tx, db(), tRef(id), S.raw, S.raw.closeRequested.by, S.now);
      return;
    }
    const g = S.gameState;
    const pl = S.players;
    const now = S.now;
    const extraTop = {};
    let dirty = S.namesChanged || S.settingsChanged;
    const fundedBalance=availableBotFunding(S,tx);

    // --- Spin arming: table full, wheel not spun yet (protocol §5) ---
    if (S.settings.spinMode && !S.raw.spin && Object.keys(pl).length >= (Number(S.settings.maxPlayers) || 3)) {
      const mult = C.spinDrawMult(rnd());
      extraTop.spin = {mult, near: mult < 100 && rnd() < 0.3, prize: C.spinPrize(S.settings.spinBuyIn, mult),fundingPending:true};
      extraTop.spinStartAt = null;
      dirty = true;
    }

    if(S.settings.spinMode && S.raw.spin?.fundingPending){
      const c=await tx.get(db().doc('clubs/'+S.table.clubId)),sponsor=c.exists&&c.data().ownerUid;
      if(sponsor){const bank=await tx.get(db().doc(`memberships/${sponsor}_${S.table.clubId}`));
        const paid=Object.values(pl).reduce((n,p)=>n+(p.spinPaid||0),0),delta=round2(paid-S.raw.spin.prize);
        if(bank.exists&&Number.isFinite(bank.data().balance)&&bank.data().balance+delta>=0){
          if(delta)S.effects.push({type:'credit',uid:sponsor,amount:delta});
          extraTop.spin={...S.raw.spin,fundingPending:false};extraTop.spinStartAt=now+7500;S.table.spinStartAt=extraTop.spinStartAt;dirty=true;
        }
      }
    }

    // --- Spin resolution: one player left with chips, hand not running ---
    if (S.settings.spinMode && S.raw.spin && !S.raw.spinDone && ["waiting", "showdown"].includes(g.phase) && (g.phase !== "showdown" || now - (g.showdownAt || 0) >= showdownDelay(g))) {
      const alive = Object.values(pl).filter((p) => p.stack > 0);
      if (alive.length === 1 && Object.keys(pl).length >= 2) {
        extraTop.spinDone = true;
        extraTop.spinWinner = alive[0].uid;
        spinPayout = {winner: alive[0], prize: (S.raw.spin || {}).prize || 0, all: Object.values(pl)};
        dirty = true;
      }
    }

    // Managed cash availability reconciles only after settlement. It uses the
    // same sponsor ledger and seat removal path as ordinary bot sessions.
    if(removeQueuedManagerSeats(S))dirty=true;
    if(await applyFixedLineup(S,fundedBalance,extraTop))dirty=true;
    if(S.raw.botLobby?.version===1){
      const managedPatch=await require('./botLobby').reconcileManagedSeats(S,removeSeat,fundedBalance);
      if(Object.keys(managedPatch).length){Object.assign(extraTop,managedPatch);dirty=true;}
    }

    // Cash bots have finite, staggered sessions. Live human waiters get a
    // vacancy at the settled boundary, including on manually opened tables.
    // No human is automatically seated or charged by this maintenance path.
    const manualHumanWaiting=!S.raw.botLobby&&require('./pokerWaitlist').normalizeWaitlist({...S.raw,players:pl},now).some(p=>p.isBot!==true);
    if(!fixedCashLineup(S.settings,S.tor)&&!S.raw.botLobby&&!S.raw.closeRequested&&!S.settings.spinMode&&!S.tor&&A.idle(S.raw)&&
       (g.phase!=='showdown'||now-(g.showdownAt||0)>=showdownDelay(g))){
      const yieldSeat=manualHumanWaiting&&Object.keys(pl).length>=A.capacity(S.settings);
      const candidates=Object.values(pl).filter(p=>p.isBot&&p.fundingUid&&!p.pendingTopUp).map(p=>({p,at:p.botLeavesAt||botSession(p.uid,p.botJoinedAt||S.raw.createdAt||now).botLeavesAt}));
      const due=yieldSeat?candidates.sort((a,b)=>Number(b.p.status==='busted'||!!b.p.leaveReq)-Number(a.p.status==='busted'||!!a.p.leaveReq)||a.at-b.at||a.p.seatIndex-b.p.seatIndex)[0]:now>=(S.raw.botRotateAfter||0)?candidates.filter(x=>x.at<=now).sort((a,b)=>a.at-b.at||a.p.seatIndex-b.p.seatIndex)[0]:null;
      if(due){
        const old=due.p,sponsor=A.payee(old),refund=round2((old.stack||0)+(old.bet||0)),bbNow=blindsOf(S).bb;
        const buy=cashBotBuyIn(S.settings,bbNow);
        const enough=!yieldSeat&&(await fundedBalance(sponsor))+refund>=buy;
        // With a vacancy already reserved, an unfunded replacement must not
        // cause another healthy bot to leave solely because a human is waiting.
        if(yieldSeat||enough||!manualHumanWaiting){
          const change=changeCashBotSeat(S,old,enough,buy,S.raw.botNameHistory||[]);
          extraTop.botRotateAfter=now+rotationGap(change.rotationKey);extraTop.botNameHistory=change.history;
          S.botRotation={clubId:S.table.clubId,tableId:S.id,action:'bot-rotation',at:now,departed:old.uid,joined:change.joined,refund,buy:enough?buy:0,...(yieldSeat?{reason:'human-waitlist'}:{})};dirty=true;
        }
      }
    }

    // --- Seat reaping (cash only): leaveReq/sitOut/busted between hands ---
    if (!S.raw.closeRequested && !S.settings.spinMode && !S.tor && A.idle(S.raw) && ["waiting", "showdown"].includes(g.phase) && (g.phase!=="showdown" || now-(g.showdownAt||0)>=showdownDelay(g))) {
      for (const p of Object.values(pl)) {
        if (p.isBot && fixedCashLineup(S.settings,S.tor) && !p.leaveReq) continue;
        const idle = p.leaveReq || (p.sitOut && p.sitOutAt && now - p.sitOutAt > 600000) ||
          (p.leavingAt && now >= p.leavingAt) ||
          (p.status === "busted" && !p.pendingTopUp && p.bustedAt && (p.isBot || now - p.bustedAt > 300000));
        if (!idle) continue;
        // A showcase table must not drain seat by seat until it dies. With no
        // human in it, a busted bot re-buys instead of standing up, so the
        // game is still running whenever somebody looks. buyTotal records it,
        // so the chip audit still balances (guardTables reads that receipt).
        if (!fixedCashLineup(S.settings,S.tor) && p.isBot && p.status === "busted" && Object.values(pl).every((q) => q.isBot) && !(manualHumanWaiting && Object.keys(pl).length >= A.capacity(S.settings))) {
          const bbNow=blindsOf(S).bb,buy=cashBotBuyIn(S.settings,bbNow),sponsor=A.payee(p);
          if((await fundedBalance(sponsor))<buy){removeSeat(S,p.uid,false);dirty=true;continue;}
          S.effects.push({type:'credit',uid:sponsor,amount:-buy});
          p.stack = buy;
          p.bet = 0;
          p.buyTotal = round2((p.buyTotal || 0) + buy);
          p.status = "active";
          delete p.bustedAt;
          dirty = true;
          continue;
        }
        removeSeat(S, p.uid, false);
        dirty = true;
      }
    }

    // --- Next hand from waiting / showdown ---
    const eligible = Object.values(pl).filter((p) => (p.stack > 0 || (S.tor ? p.pendingTournamentChips : p.pendingTopUp) > 0) && (S.tor || S.settings.spinMode || !p.sitOut || fixedCashLineup(S.settings,S.tor) && p.isBot && p.stack===0 && p.pendingTopUp>0) && p.status!=="out" && (p.status!=="busted" || (S.tor ? p.pendingTournamentChips : p.pendingTopUp)>0));
    const activeSpin=extraTop.spin||S.raw.spin;
    const spinGate = !S.raw.closeRequested && tournamentReady(S) && (S.settings.spinMode ? activeSpin && !activeSpin.fundingPending && now >= (extraTop.spinStartAt||S.raw.spinStartAt||Infinity) && !S.raw.spinDone && !extraTop.spinDone : true);
    if (g.phase === "waiting" && eligible.length >= 2 && spinGate) {
      startHand(S);
      dirty = true;
    } else if (g.phase === "showdown" && spinGate && !extraTop.spinDone) {
      const wait = showdownDelay(g);
      if (now - (g.showdownAt || 0) >= wait && A.idle({...S.raw,players:pl,gameState:g})) {
        // Even with one/zero players, finish the display interval. startHand
        // clears public/private cards and enters waiting without dealing.
        startHand(S);
        dirty = true;
      }
    } else if (g.phase === "dc_selection") {
      const stuck = now - (g.turnStartedAt || 0);
      const picker = pl[g.dcUid];
      if (picker && picker.isBot && stuck > 2200) {
        const keys = Object.keys(C.GAME_CARDS).filter(game => C.gameFitsTable(game, S.settings, Object.keys(pl).length));
        executeDeal(S, keys[crypto.randomInt(0, keys.length)]);
        dirty = true;
      } else if (stuck > 25000) {
        executeDeal(S, S.settings.baseGameType || "NLH");
        dirty = true;
      }
    } else if (g.phase === "discard") {
      const stuck = now - (g.turnStartedAt || 0);
      let acted = false;
      activesOf(pl).forEach((p) => {
        if ((S.priv[p.uid] || []).length !== 3) return;
        if (p.isBot && stuck > 1600) acted = applyDiscard(S, p.uid, botDiscardIndex(S.priv[p.uid] || [], g.board || [])) || acted;
      });
      if (!acted && stuck > 25000) {
        const holdout = activesOf(pl).find((p) => (S.priv[p.uid] || []).length === 3);
        if (holdout) acted = applyDiscard(S, holdout.uid, holdout.isBot ? botDiscardIndex(S.priv[holdout.uid] || [], g.board || []) : crypto.randomInt(0, 3));
      }
      dirty = dirty || acted;
    } else if (BETTING.includes(g.phase)) {
      if (g.allInReveal) {
        if (g.ritOffer && resolveRitIfDue(S)) dirty = true; // offer settled (agreed or expired)
        if (!g.ritOffer && now - (g.turnStartedAt || 0) >= runoutDelay(g)) {
          g.turnStartedAt = now;
          advancePhase(S);
          dirty = true;
        }
      } else if (g.activeTurnUid) {
        const actor = pl[g.activeTurnUid];
        const stuck = now - (g.turnStartedAt || 0);
        if (!actor || actor.status !== "active") { // watchdog port (index.html:10595-10610)
          const acts = activesOf(pl);
          if (acts.length === 1) finishEarlyWin(S, acts[0].uid);
          else if (acts.length === 0) {
            g.phase = "waiting";
            g.activeTurnUid = null;
          } else {
            g.activeTurnUid = firstAfterDealerIn(pl, g);
            g.turnStartedAt = now;
          }
          dirty = true;
        } else if (actor.isBot && now >= botActionDeadline(g, actor)) {
          const controlled = claimedBotDeadline(g, actor) !== undefined;
          delete actor.manualControl;
          const move = controlled ? {action:g.highestBet > (actor.bet || 0) ? 'fold' : 'call'} : botAction(S, actor.uid);
          applyAction(S, actor.uid, move.action, move.amount, false);
          dirty = true;
        } else if (!actor.isBot) {
          const limit = humanDecisionLimit(actor,g,S.settings,now);
          if (stuck > limit) {
            const toCall = round2(Math.max(0, g.highestBet - (actor.bet || 0)));
            applyAction(S, actor.uid, toCall > 0 ? "fold" : "call", undefined, true);
            dirty = true;
          }
        }
      }
    }
    if(spinPayout){
      const {winner,prize,all}=spinPayout;
      if(prize>0)S.effects.push({type:'credit',uid:A.payee(winner),amount:prize});
      S.effects.push({type:'gameLog',entries:all.filter(p=>!p.isBot).map(p=>({uid:p.uid,username:p.name,profit:p.uid===winner.uid?round2(prize-(p.spinPaid||0)):-round2(p.spinPaid||0),rake:0}))});
    }
    if (dirty || Object.keys(extraTop).length) await commitState(tx, S, extraTop);
    else S.effects = [];
  });
  if (S) await runEffects(S);
  return {};
}

// Stand a seat up inside a loaded state (cash rules; spin/tour pay nothing).
// Port of the pkLeave expectations (protocol §3.4) + leftStacks (index.html:10228).
function removeSeat(S, uid, inHand) {
  if(S.table.tournamentId)throw new HttpsError('failed-precondition','Tournament seats cannot cash out');
  const p = S.players[uid];
  if (!p) return;
  const g = S.gameState;
  if ((p.bet || 0) > 0 && inHand) { // forfeit live bet into an extra pot
    const elig = activesOf(S.players).filter((q) => q.uid !== uid).map((q) => q.uid);
    g.pots = [...(g.pots || []), {amount: round2(p.bet), eligible: elig}];
  }
  const stack = round2(p.stack || 0);
  const credit = S.settings.spinMode ?
    (S.raw.spin || S.table.spin ? 0 : round2(p.spinPaid || 0)) :
    round2(stack + (p.pendingTopUp || 0) + (inHand ? 0 : (p.bet || 0)));
  delete S.players[uid];
  if (g.activeTurnUid === uid) {
    const acts = activesOf(S.players);
    if (acts.length === 1 && BETTING.includes(g.phase)) finishEarlyWin(S, acts[0].uid);
    else if (BETTING.includes(g.phase)) {
      g.activeTurnUid = firstAfterDealerIn(S.players, g);
      g.turnStartedAt = S.now;
    } else g.activeTurnUid = null;
  }
  if(credit>0)S.effects.push({type:'credit',uid:A.payee(p),amount:credit});
  if(!S.settings.spinMode&&!p.isBot){
    S.effects.push({type:'gameLog',entries:[{uid,username:p.name,profit:round2(credit-(p.buyTotal??stack)),rake:0}]});
    if(stack>0){S.leftWrites=S.leftWrites||{};S.leftWrites[uid]={amount:stack,at:S.now};}
  }

}

/* ============================ callables ============================ */

const CALL_OPTS = {region: "us-central1"};
const GOD_CALL_OPTS = {...CALL_OPTS, secrets:[accessSecret]};

const authedUid = (request) => {
  const uid = request.auth && request.auth.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first");
  return uid;
};
const reqTableId = (request) => {
  const id = request.data && request.data.tableId;
  if (!id || typeof id !== "string") throw new HttpsError("invalid-argument", "Missing tableId");
  return id;
};

// Public readiness contains no identity, balances, cards or admin capabilities.
exports.pkSecurityStatus = onCall(CALL_OPTS, async () => ({
  available: !require("./pokerSecurity").POKER_SECURITY_PAUSED,
  reason: require("./pokerSecurity").POKER_SECURITY_PAUSED ? "security-review" : null
}));

// pkDeal — protocol §3.1. Must finish well under the client's 7s race.
exports.pkDeal = onCall({...GOD_CALL_OPTS, minInstances: 1}, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  let S = null;
  await db().runTransaction(async (tx) => {
    S = await loadState(tx, id, {withCards: true});
    const god = isGodAuth(request.auth);
    if (!S.players[uid] && !god) throw new HttpsError("permission-denied", "You are not seated at this table");
    if (S.raw.closeRequested) throw new HttpsError('failed-precondition', 'This table is closing after the current hand');
    const phase = S.gameState.phase || "waiting";
    if (!["waiting", "showdown"].includes(phase)) {
      S.effects = [];
      S = null; // someone already dealt — idempotent success
      return;
    }
    if (S.settings.spinMode) {
      const armed = S.raw.spin && S.raw.spinStartAt && Date.now() >= S.raw.spinStartAt && !S.raw.spinDone;
      if (!armed) throw new HttpsError("failed-precondition", "The spin has not started yet");
    }
    if(phase==='showdown'&&S.now-(S.gameState.showdownAt||0)<showdownDelay(S.gameState)){S=null;return;}
    const patch={};
    removeQueuedManagerSeats(S);
    await applyFixedLineup(S,availableBotFunding(S,tx),patch);
    startHand(S);
    await commitState(tx, S, patch);
  });
  if (S) await runEffects(S);
  return {ok: true};
});

// pkAct — protocol §3.2. amount is the TARGET TOTAL bet for the street.
async function playerAction(request) {
  const started = performance.now();
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  const {action, amount, auto} = request.data || {};
  if (!["fold", "call", "raise"].includes(action)) throw new HttpsError("invalid-argument", "Unknown action");
  if(action==='raise'&&(!Number.isFinite(amount)||amount<0))throw new HttpsError('invalid-argument','Invalid raise amount');
  const result = await A.command(request,'action',async(tx,database,actor)=>{
    const S=await loadState(tx,id,{withCards:true}),g=S.gameState,e=request.data.expectedTurn;
    await A.member(tx,database,S.table.clubId,request);
    if(!e || e.handN!==g.handN || e.phase!==g.phase || e.turnStartedAt!==g.turnStartedAt || e.highestBet!==g.highestBet)throw new HttpsError('failed-precondition','This turn already changed');
    applyAction(S,actor,action,amount,false);
    await commitState(tx,S);
    return {ok:true,tableId:id,tableUpdate:playerView.actionUpdate(S)};
  });
  // Old request receipts can hold the historical full engine update. Apply the
  // current player protocol on replay as well as when recording a new action.
  return {...playerView.confirmation(result),timing:{serverMs:Math.round(performance.now()-started)}};
}
const routePlayerAction=require('./pokerActionRegion').createActionRouter();
exports.pkActEurope=onCall({region:'europe-west1',minInstances:0},playerAction);
exports.pkAct=onCall(CALL_OPTS,request=>{
  authedUid(request);
  require('./pokerSecurity').requirePokerAvailable();
  return routePlayerAction(request,playerAction);
});

// A claim covers the current hand. Its private audit record also identifies
// its operator; the seat carries only the record ID and hand number.
exports.pkBotTurn = onCall(GOD_CALL_OPTS, async request => {
  authedUid(request);
  if (!isGodAuth(request.auth)) A.fail('permission-denied', 'GOD MODE access required');
  require('./pokerSecurity').requirePokerAvailable();
  const id = reqTableId(request), data = request.data;
  const target = A.key(data.targetUid, 'bot'), op = data.op;
  if (!['claim', 'release', 'autoTurn', 'fold', 'check', 'call', 'raise'].includes(op)) A.fail('invalid-argument', 'Unknown bot action');
  return A.command(request, 'god-bot-turn', async (tx, database, uid) => {
    const betting = !['claim', 'release'].includes(op);
    const S = await loadState(tx, id, {withCards: betting});
    await A.member(tx, database, S.table.clubId, request);
    const g = S.gameState, p = S.players[target], t = S.raw;
    if (t.type !== 'poker' || t.archived || t.spinDone || t.tournament?.finished || t.tournament?.cancelled ||
        (S.tor && S.tor.status !== 'running') || !p || p.uid !== target || p.isBot !== true ||
        p.status !== 'active' || !(p.stack > 0) || g.allInReveal || !BETTING.includes(g.phase) ||
        !Number.isInteger(g.handN) || g.handN !== data.handN) {
      A.fail('failed-precondition', 'This bot has no betting decision in that hand');
    }
    const control = p.manualControl?.handN === g.handN ? p.manualControl : null;
    const takeover = op === 'claim' && data.mode === 'turn';
    if (takeover && (g.activeTurnUid !== target || data.turnStartedAt !== g.turnStartedAt ||
        data.phase !== g.phase || data.highestBet !== g.highestBet)) A.fail('failed-precondition','This turn has changed');
    const quick = data.mode === 'quick' && ['fold','check','call','raise'].includes(op);
    const interventionEnds = claimedBotDeadline(g,p) ?? (g.turnStartedAt + BOT_CONTROL_WINDOW_MS);
    if ((betting || op === 'claim') && g.activeTurnUid === target &&
        (!Number.isFinite(g.turnStartedAt) || S.now >= interventionEnds)) {
      A.fail('failed-precondition', 'This turn has expired');
    }
    const audit = database.collection('_pkAudit');
    if (control) {
      const claim = (await tx.get(audit.doc(control.id))).data();
      if (!claim || claim.uid !== uid || claim.tableId !== id || claim.targetUid !== target) {
        A.fail('permission-denied', 'Another operator controls this bot');
      }
      if (!quick && op !== 'claim' && data.controlId !== control.id) A.fail('failed-precondition', 'Bot control has changed');
    } else if (op !== 'claim' && !quick) {
      A.fail('failed-precondition', 'Take control of this hand first');
    }
    if (op === 'claim' && control && (!takeover || control.turnStartedAt === g.turnStartedAt)) {
      return control.until ? {controlId:control.id, until:control.until} : {controlId:control.id};
    }
    const record = audit.doc();
    const details = {action: 'god-bot-turn', op, uid, tableId: id, clubId: S.table.clubId,
      targetUid: target, handN: g.handN, phase: g.phase, turnStartedAt: g.turnStartedAt, at: S.now};
    if (betting) {
      if (g.activeTurnUid !== target || data.phase !== g.phase || data.turnStartedAt !== g.turnStartedAt ||
          data.highestBet !== g.highestBet) A.fail('failed-precondition', 'This turn has changed');
      const bet = p.bet || 0, call = round2(Math.max(0, g.highestBet - bet));
      if ((op === 'check' && call > 0) || (op === 'call' && call === 0)) A.fail('failed-precondition', 'The call amount has changed');
      if (op === 'raise') {
        const stackTotal = round2(bet + p.stack);
        const min = Math.min(stackTotal, round2(g.highestBet + g.minRaise));
        const pot = (g.pots || []).reduce((sum,x) => sum + x.amount, 0) +
          Object.values(S.players).reduce((sum,x) => sum + (x.bet || 0), 0);
        const potLimit = String(g.currentGameType).startsWith('Omaha') && (g.currentGameType === 'Omaha 7' || S.settings.omahaPotLimit !== false);
        const max = potLimit ? Math.min(stackTotal, round2(g.highestBet + pot + call)) : stackTotal;
        if (typeof data.amount !== 'number' || !Number.isFinite(data.amount) || round2(data.amount) !== data.amount ||
            data.amount <= g.highestBet || data.amount < min || data.amount > max) A.fail('invalid-argument', 'Raise is outside the legal range');
        details.raiseTo = data.amount;
      }
      if (op === 'autoTurn') {
        const move = botAction(S, target);
        applyAction(S, target, move.action, move.amount, false);
      } else {
        p.manuallyPlayedHand = g.handN;
        applyAction(S, target, op === 'check' ? 'call' : op, data.amount, false);
      }
      if (control?.turnStartedAt != null) delete p.manualControl;
      await commitState(tx, S);
    } else {
      const next = op === 'claim' ? {id: record.id, handN: g.handN} : null;
      if (takeover) {
        next.turnStartedAt = g.turnStartedAt;
        next.until = g.turnStartedAt + Math.min(15, Number(S.settings.actionTime) || 15)*1000;
        details.until = next.until;
      }
      tx.update(tRef(id), {['players.' + target + '.manualControl']: next, 'gameState.__seq': (g.__seq || 0) + 1});
    }
    tx.set(record, details);
    if (takeover) return {controlId:record.id, until:details.until};
    return op === 'claim' ? {controlId: record.id} : {ok: true};
  });
});

// pkTick — protocol §3.3. Called by every viewer; cheap + idempotent.
exports.pkTick = onCall(CALL_OPTS, async (request) => {
  authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  return tickTable(reqTableId(request));
});

// A second table can be watched without advancing its hand or waiting on a clock tick.
exports.pkSeatPreview = onCall(CALL_OPTS, async request => {
  authedUid(request);
  require('./pokerSecurity').requirePokerAvailable();
  return {preview:await require('./pokerSeatPreview').readSeatPreview(db(),request,reqTableId(request))};
});

// pkLeave — protocol §3.4. Self stand-up, or admin kick with targetUid.
exports.pkLeave = onCall(CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  const target = (request.data || {}).targetUid || uid;
  let S = null,notice=false,queued=false,ignored=false;
  const kick=target!==uid && request.data?.intent==='kick';
  const leave=async tx => {
    notice=false;queued=false;ignored=false;S = await loadState(tx, id, {withCards: true});
    if (target !== uid) {
      try {
        await A.tableManager(tx,db(),S.table.clubId,request);
      } catch (error) {
        // Pre-v323 browsers attempted an admin kick every 12s for another
        // player's queued leave / expired sit-out. Never execute those kicks.
        // A non-throwing, explicitly ignored result stops their recurring toast;
        // the authoritative tick remains responsible for all seat maintenance.
        const p = S.players[target];
        const legacyMaintenance = request.data?.intent == null && !S.tor &&
          (!p || !p.isBot && p.status !== 'busted' &&
            (p.leaveReq || p.sitOut && S.now - (p.sitOutAt || 0) > 600000));
        if (error.code !== 'permission-denied' || !legacyMaintenance) throw error;
        await A.member(tx,db(),S.table.clubId,request);
        ignored=true;S=null;return; // no writes, refunds, role changes or tick
      }
    }
    const p = S.players[target];
    if (!p) {
      S = null;
      return; // already gone — success
    }
    if(p.isBot && fixedCashLineup(S.settings,S.tor) && target!==uid){
      if(!request.data?.intent){ignored=true;S=null;return;}
      throw new HttpsError('failed-precondition','Use Free seat after hand for a fixed lineup bot');
    }
    if(kick && (S.tor || S.settings.spinMode && S.raw.spin && !S.raw.spinDone))
      throw new HttpsError('failed-precondition','Seats are held until this event ends');
    const inHand=!A.idle(S.raw);
    const showingAward=kick && !S.settings.spinMode && S.gameState.phase==='showdown' &&
      S.now-(S.gameState.showdownAt||0)<showdownDelay(S.gameState);
    const participates=inHand&&((p.cardCount||0)>0||(p.bet||0)>0||(S.priv[target]||[]).length>0||(S.gameState.pots||[]).some(pot=>(pot.eligible||[]).includes(target)));
    const noticeMs=(p.stack>0||participates)?(S.settings.leaveNoticeMins||0)*60000:0,otherHumans=Object.values(S.players).some(q=>q.uid!==uid&&!q.isBot),profitBB=((p.stack||0)+(p.bet||0)-(p.buyTotal||0))/(S.settings.blinds*2);
    if(target===uid&&!S.tor&&!S.settings.spinMode&&noticeMs&&otherHumans&&(!(S.settings.leaveNoticeBB>0)||profitBB>=S.settings.leaveNoticeBB)){if(!p.leavingAt)p.leavingAt=S.now+noticeMs;if(S.now<p.leavingAt){notice=true;await commitState(tx,S);return;}}
    if(S.tor||S.settings.spinMode&&S.raw.spin&&!S.raw.spinDone){p.sitOut=true;p.sitOutAt=S.now;p.lastSeen=S.now;}
    else if(participates||showingAward){p.leaveReq=S.now;p.sitOutNext=true;if(kick)p.managerRemoval=true;queued=true;}
    else removeSeat(S,target,false);
    await commitState(tx, S);
    if(!S.players[target])tx.set(privRef(id, target), {cards: []});
  };
  const transact=async tx=>{
    await leave(tx);
    if(ignored)return {ok:false,ignored:true,reason:'server-maintenance',clientUpdateRequired:true};
    return {ok:true,notice,queued};
  };
  const result=kick && request.data.requestId ? await A.command(request,'remove-seat',transact) : await db().runTransaction(transact);
  if (S) await runEffects(S);
  return result;
});

// pkRit — protocol §3.5.
exports.pkRit = onCall(CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  if(typeof request.data?.agree!=='boolean')throw new HttpsError('invalid-argument','Choose whether to accept this runout');
  const agree = request.data.agree;
  await db().runTransaction(async (tx) => {
    const S = await loadState(tx, id);
    const g = S.gameState;
    if (!g.ritOffer || S.now >= g.ritOffer.until) return;
    await A.member(tx,db(),S.table.clubId,request);
    const runs=g.ritOffer.runs||2;
    if ((request.data.runs??2)!==runs || (request.data.until!=null&&request.data.until!==g.ritOffer.until) ||
        (runs===3&&request.data.until!==g.ritOffer.until)) throw new HttpsError('failed-precondition','The runout offer changed');
    const p = S.players[uid];
    if (!p || p.status !== "active") return;
    if (!cashRunoutsAllowed(S) || !g.allInReveal || g.ritAgree?.[uid]!==undefined) return;
    g.ritAgree = {...(g.ritAgree || {}), [uid]: agree};
    if(agree && activesOf(S.players).every(seat=>g.ritAgree[seat.uid]===true)){
      const deckSnapshot=await tx.get(privRef(id,'_engine'));
      S.deck=deckSnapshot.exists?deckSnapshot.data().deck||[]:[];
    }
    const resolved=resolveRitIfDue(S);
    tx.update(tRef(id), {
      "gameState.ritAgree":g.ritAgree,"gameState.__seq":(g.__seq||0)+1,
      ...(resolved?{"gameState.ritOffer":null,"gameState.board2":g.board2||null,"gameState.board3":g.board3||null}:{})
    });
  });
  return {ok: true};
});

// pkReveal — protocol §3.6: publish my mucked cards on the felt.
exports.pkReveal = onCall(CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  await db().runTransaction(async (tx) => {
    const S = await loadState(tx, id);
    await A.member(tx,db(),S.table.clubId,request);
    const p = S.players[uid];
    if (!p || p.cardCount === 0 || p.left === true || S.gameState.phase !== "showdown") throw new HttpsError("failed-precondition", "Nothing to reveal now");
    const okState = p.mucked === true || p.status === "folded" || (S.gameState.earlyWin && p.status === "active");
    if (!okState || p.reveal || !['active','folded','busted'].includes(p.status)) return;
    const cs = await tx.get(privRef(id, uid));
    const cards = cs.exists ? playerView.cards(cs.data().cards) : [];
    if (!cards.length || (Number.isInteger(p.cardCount) && cards.length !== p.cardCount)) return;
    tx.update(tRef(id), {[`players.${uid}.reveal`]: true, [`players.${uid}.mucked`]: false, [`players.${uid}.cards`]: cards});
  });
  return {ok: true};
});

// pkPickGame — protocol §3.7. Errors must mention "your pick"/"dc_selection".
exports.pkPickGame = onCall(CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  const gameType = (request.data || {}).gameType;
  if (!C.GAME_CARDS[gameType]) throw new HttpsError("invalid-argument", "Unknown game type");
  let S = null;
  await db().runTransaction(async (tx) => {
    S = await loadState(tx, id, {withCards: true});
    if (S.gameState.phase !== "dc_selection") throw new HttpsError("failed-precondition", "Not in dc_selection");
    if (S.gameState.dcUid !== uid) throw new HttpsError("permission-denied", "Not your pick");
    executeDeal(S, gameType);
    await commitState(tx, S);
  });
  await runEffects(S);
  return {ok: true};
});

// pkDiscard — protocol §3.8. index is a position in MY priv cards array.
exports.pkDiscard = onCall(CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  require("./pokerSecurity").requirePokerAvailable();
  const id = reqTableId(request);
  const index = Number((request.data || {}).index);
  let S = null;
  await db().runTransaction(async (tx) => {
    S = await loadState(tx, id, {withCards: true});
    if (!applyDiscard(S, uid, index)) throw new HttpsError("failed-precondition", "Cannot discard now");
    await commitState(tx, S);
  });
  await runEffects(S);
  return {ok: true};
});

// Occupancy summaries use the same verified GOD allowlist, without reading cards.
exports.godLobbyCounts = require("./godLobby").createCallable({onCall, HttpsError, db, isGodAuth, CALL_OPTS:GOD_CALL_OPTS});

// godPeek — protocol §3.9. GOD accounts only: all hands + the coming runout.
exports.godPeek = require("./godPeek").createCallable({onCall, HttpsError, db, isGodAuth, CALL_OPTS:GOD_CALL_OPTS});
exports.pkBotChat = require("./godBotChat").createCallable({onCall, HttpsError, isGodAuth, CALL_OPTS:GOD_CALL_OPTS});

// admFixGameLog — protocol §3.10: delete duplicate gameLog docs for a club.
exports.admFixGameLog = onCall(GOD_CALL_OPTS, async (request) => {
  const uid = authedUid(request);
  const email = request.auth.token && request.auth.token.email;
  const clubId = (request.data || {}).clubId;
  if (!clubId) throw new HttpsError("invalid-argument", "Missing clubId");
  if (!isGodAuth(request.auth)) {
    const clubSnap = await db().doc(`clubs/${clubId}`).get();
    if (!clubSnap.exists || clubSnap.data().ownerUid !== uid) {
      throw new HttpsError("permission-denied", "Owner only");
    }
  }
  const snap = await db().collection("gameLog").where("clubId", "==", clubId).get();
  const seen = new Set();
  const dupes = [];
  snap.docs.forEach((d) => {
    const e = d.data();
    const key = [e.uid, e.tableId, e.at, e.profit, e.rake, e.game].join("|");
    if (seen.has(key)) dupes.push(d.ref);
    else seen.add(key);
  });
  for (let i = 0; i < dupes.length; i += 300) {
    await Promise.all(dupes.slice(i, i + 300).map((r) => r.delete().catch(() => {})));
  }
  return {deleted: dupes.length};
});

// ---- Scheduled tournament auto-start ----
// Fires every minute on the SERVER, so a scheduled tournament flips to
// 'running' exactly at its start time (anchored to the advertised startAt) —
// no admin needs to be online. Table seeding then happens on the first club
// client that sees a running tournament with no tables (index.html fallback
// seeder), so play begins the moment players are looking at it.
const {onSchedule} = require("firebase-functions/v2/scheduler");
exports.tourAutoStart = onSchedule('every 1 minutes',async()=>{
  if(require('./pokerSecurity').POKER_SECURITY_PAUSED)return;
  const snap=await db().collection('tournaments').where('authorityVersion','==',2).get();
  for(const d of snap.docs)if(['reg','running'].includes(d.data().status))try{await Tours.tickTournament(d.id);}catch(e){console.error('Tournament tick',d.id,e.message);}
});
exports.tableAutoDrive = onSchedule({schedule:'every 1 minutes',timeoutSeconds:120,memory:'1GiB',region:'us-central1'},async()=>{
  if(require('./pokerSecurity').POKER_SECURITY_PAUSED)return;
  const started=Date.now();
  await require('./botLobby').maintainBotLobbies(db(),started);
  while(Date.now()-started<50000){
    const tours=await db().collection('tournaments').where('authorityVersion','==',2).get();
    for(const d of tours.docs)if(['reg','running'].includes(d.data().status))try{await Tours.tickTournament(d.id);}catch(e){console.error('Tournament driver',d.id,e.message);}
    const snap=await db().collection('tables').where('authorityVersion','==',2).get();
    const rows=snap.docs.filter(d=>!d.data().tournament?.finished&&(d.data().closeRequested||Object.keys(d.data().players||{}).length));
    for(let i=0;i<rows.length;i+=8)await Promise.all(rows.slice(i,i+8).map(d=>(d.data().cardGameVersion===1?require('./cardGames').__cardInternals.tickTable(db(),d.id):tickTable(d.id)).catch(e=>console.error('Table driver',d.id,e.message))));
    if(!rows.length)return;await new Promise(resolve=>setTimeout(resolve,1500));
  }
});

// Test hook — a plain object, ignored by the Functions deploy loader.
exports.__engineInternals = {loadState,commitState,tickTable,tickMayAdvance,maybeOfferRit,resolveRitIfDue,remainingRabbitCards,startHand, executeDeal, applyAction, advancePhase, finishEarlyWin, runShowdown, applyDiscard, removeSeat, activesOf, botAction, botCallPrice, botDiscardIndex, preflopTier, equityOf, rangeFacing, rangeHandStrength};


