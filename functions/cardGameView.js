'use strict';
const {createHash}=require('node:crypto');
const {fields,records}=require('./pokerPlayerView');

// Old engine identities also occur in completed results, chat targets and turn
// references after a seat has gone. Keep their public references stable.
function seatId(id){
 if(typeof id!=='string'||!id.startsWith('bot_'))return id;
 return createHash('sha256').update('card-seat/'+id).digest('hex').slice(0,28);
}
function identities(row,names){
 for(const key of names)if(typeof row[key]==='string')row[key]=seatId(row[key]);
 return row;
}
const card=c=>fields(c,'id val v suit hidden');
const cardList=cards=>records(cards,card);
function results(value){
 if(!value)return null;
 const result=fields(value,'durakName share rake pot pv stake endedAt');
 if(Array.isArray(value.winners))result.winners=value.winners.filter(v=>typeof v==='string');
 if(Array.isArray(value.winnerAmounts))result.winnerAmounts=value.winnerAmounts.filter(Number.isFinite);
 if(Array.isArray(value.rows))result.rows=records(value.rows,r=>({
  ...identities(fields(r,'uid name pts roy foul fl money stack busted rainbow'),['uid']),
  // Only resolved public board jokers are eligible. Never spread a result
  // object or copy another private hand state into this projection.
  ...(r.resolved?{resolved:Object.fromEntries(['oj1','oj2']
   .filter(id=>Number.isInteger(r.resolved[id]?.v)&&r.resolved[id].v>=2&&r.resolved[id].v<=14&&['♠','♥','♦','♣'].includes(r.resolved[id].suit))
   .map(id=>[id,fields(r.resolved[id],'v suit')]))}:{}),
  hands:r.hands?fields(r.hands,'t m b'):null
 }));
 return result;
}
function seat(p,type){
 const row=identities(fields(p,'uid name username photo avatarSeed seatIndex status left out inHand stack cardCount flC flNext'),['uid','avatarSeed']);
 for(const name of type==='durak'?['cards']:['top','mid','bot','pending'])if(Array.isArray(p[name]))row[name]=cardList(p[name]);
 if(type==='ofc')row.disc=[]; // Private to the authenticated player's own document.
 return row;
}
// Receives a card-masked snapshot. Use a field allowlist throughout: adding
// data to the private engine must not add it to a seat, chat, or results feed.
function project(t){
 const v=identities(fields(t,'type clubId hostUid createdAt authorityVersion cardGameVersion status pot street seq handN turnUid turnStartedAt showdownAt discard trumpSuit roundCap attackerUid defenderUid archived tournamentId autoStartAt deckCount chatMuted'),['hostUid','turnUid','attackerUid','defenderUid']);
 v.settings=fields(t.settings,'name tableName buyIn rakePercent maxPlayers serverEngine stake deckSize variant jokers bluffEnabled bluff');
 v.players=Object.fromEntries(Object.entries(t.players||{}).filter(([,p])=>p).map(([id,p])=>[seatId(id),seat(p,t.type)]));
 v.deck=[];v.trumpCard=t.type==='durak'&&t.trumpCard?card(t.trumpCard):null;
 v.pairs=records(t.type==='durak'?t.pairs:[],p=>({...identities(fields(p,'by blind'),['by']),a:card(p.a),d:p.d?card(p.d):null}));
 for(const key of ['passed','finishOrder'])if(Array.isArray(t[key]))v[key]=t[key].filter(u=>typeof u==='string').map(seatId);
 v.waitlist=records(t.waitlist,p=>identities(fields(p,'uid name at seenAt'),['uid']));
 const chat=m=>identities(fields(m,'uid name text at emoji gift giftE to floor'),['uid','to']);
 v.chat=records(t.chat,chat);v.floorCall=t.floorCall?chat(t.floorCall):null;
 v.closeRequested=t.closeRequested ? (typeof t.closeRequested==='object'?identities(fields(t.closeRequested,'by at'),['by']):true):null;
 if(t.tournament!=null)v.tournament=typeof t.tournament==='object'?fields(t.tournament,'id name final finished cancelled'):t.tournament;
 v.lastResults=results(t.lastResults);
 return v;
}
function privilegedPlayers(players){
 return Object.fromEntries(Object.entries(players).map(([id,p])=>{
  const copy=identities({...p},['uid','avatarSeed']);
  if('disc' in copy)copy.disc=[];
  return [seatId(id),copy];
 }));
}
function counts(tableId,t){
 const {summarize}=require('./godLobby');
 const players=Object.fromEntries(Object.entries(t.players).map(([id,p])=>[seatId(id),p]));
 return summarize(tableId,{players});
}
module.exports={project,seatId,privilegedPlayers,counts};
