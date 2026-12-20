"""Patch the desktop and in-app read-only settlement models together."""

MODEL = r"""// One source for the authenticated summary, PDF and Excel game columns.
const gameColumns=[
 money('nlhNet','NLH',16),money('omaha4Net','Omaha 4',16),money('omaha5Net','Omaha 5',16),
 money('omaha6Net','Omaha 6',16),money('omaha7Net','Omaha 7',16),money('pineappleNet','Pineapple',16),
 money('dcNet','Dealer’s Choice',20),money('ofcNet','Chinese Poker',20),money('durakNet','Durak',16),
 money('rummyNet','RUMMY',16)
];
const tournamentColumn=money('tournamentNet','Tournament',18);
const netKeys=[...gameColumns,tournamentColumn,fiveOColumn].map(c=>c.key);
const emptyGames=value=>Object.fromEntries(netKeys.map(key=>[key,value]));
const safePlus=(a,b)=>Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&Number.isSafeInteger(a+b)?a+b:null;
const tokens=new Map([
 ['nlh','nlhNet'],['nlhe','nlhNet'],['texasholdem','nlhNet'],['holdem','nlhNet'],
 ['pineapple','pineappleNet'],['pine','pineappleNet'],
 ['dc','dcNet'],['dealerchoice','dcNet'],['dealerschoice','dcNet'],
 ['ofc','ofcNet'],['chinesepoker','ofcNet'],['openfacechinese','ofcNet'],['pineappleofc','ofcNet'],
 ['durak','durakNet'],['rummy','rummyNet'],['fiveo','fiveOResult'],['five0','fiveOResult']
]);
for(const n of [4,5,6,7])for(const prefix of ['omaha','plo'])tokens.set(prefix+n,'omaha'+n+'Net');
const normalizeGame=v=>String(v??'').trim().toLowerCase().replace(/[\s'’_-]/g,'');
function gameKey(row){
 // Only explicit game codes or structured source IDs. Never use table names.
 const kind=normalizeGame(row.kind),source=String(row.tableId||'').toLowerCase();
 if(kind&&kind!=='cash'&&kind!=='game'&&kind!=='match'&&kind!=='cashout'&&kind!=='tournament'&&!tokens.has(kind))return null;
 if(kind==='tournament'||source.startsWith('tournament:')||row.tournamentId)return 'tournamentNet';
 const typed=[row.gameType,row.pokerType,row.game,kind].map(normalizeGame).map(v=>tokens.get(v)).filter(Boolean);
 const match=/^(rummy|ofc|durak|fiveo|five0):.+/.exec(source);
 if(match)typed.push(tokens.get(match[1]));
 return typed.length&&typed.every(key=>key===typed[0])?typed[0]:null;
}
function residual(row){
 let value=Object.hasOwn(row,'originalResult')?row.originalResult:row.result;
 if(!Number.isSafeInteger(value))return null;
 for(const key of netKeys)if(row[key]!=null)value=safePlus(value,-row[key]);
 return value;
}
function cardTotals(rows){
 const amount=key=>rows.reduce((n,r)=>safePlus(n,r[key]),0);
 const totals=Object.fromEntries(netKeys.map(key=>[key,amount(key)]));
 // The net of a discounted row is different from the original game result.
 // Unverifiable columns remain blank and their value stays in Poker / Other.
 totals.pokerResult=residual({...totals,result:rows.reduce((n,r)=>safePlus(n,Object.hasOwn(r,'originalResult')?r.originalResult:r.result),0)});
 return totals;
}
function cardNet(entry,legacy){
 const values=legacy?entry:entry.totals;
 const withFive=net=>{
  if(values&&Object.hasOwn(values,'fiveOResult'))net.fiveOResult=Number.isSafeInteger(values.fiveOResult)?values.fiveOResult:null;
  return net;
 };
 const missing=()=>withFive(emptyGames(null));
 if(legacy){
  if(!entry.cardNet)return missing();
  return withFive(Object.fromEntries(netKeys.map(key=>[key,Number.isSafeInteger(entry.cardNet[key])?entry.cardNet[key]:null])));
 }
 if(!Array.isArray(entry.rows))return missing();
 const net=emptyGames(0);
 let check=0;
 for(const row of entry.rows){
  if(!row)return missing();
  if(row.voided||row.void||row.status==='void'||row.kind==='void')continue;
  check=safePlus(check,row.result);
  if(check===null)return missing();
  const key=gameKey(row);
  if(key)net[key]=safePlus(net[key],row.result);
 }
 if(check!==values?.result)return missing();
 return withFive(net);
}

// Date reports use their existing staff-scoped history. A stale, partial or
// failed page must not be mistaken for a complete list of zero results.
async function cardHistory(data,clubId,call,current){
 const report=data.legacyReport;
 const start=data.dateRange?.fromAt??data.cycle?.startAt;
 const end=data.dateRange?.toAt??data.cycle?.endAt??Infinity;
 const stamp=report.asOf;
 if(!Number.isSafeInteger(start)||start>=end||!Number.isSafeInteger(stamp))throw Error('Unknown report dates');
 const accounts=new Map(report.players.map(p=>[p.uid,{net:emptyGames(0),recorded:new Set(),poker:0}]));
 const cursors=new Set(),seen=new Set();
 let cursor;
 do{
  if(!current())return null;
  const page=await call('pkClubDirectory',{clubId,reportSection:'gameLog',pageSize:200,...(cursor?{cursor}:{})});
  if(!current())return null;
  if(!Array.isArray(page?.records)||typeof page.hasMore!=='boolean')throw Error('Invalid game history');
  for(const row of page.records){
   const p=accounts.get(row.uid);
   if(!p||row.clubId!==clubId||row.rakeSource==='bot'||row.isBot||row.uid.startsWith('bot_'))continue;
   if(row.voided||row.void||row.status==='void'||row.kind==='void')continue;
   const key=gameKey(row);
   const generic=!key&&normalizeGame(row.game)==='poker'&&['','cash','cashout'].includes(normalizeGame(row.kind));
   if(!key&&!generic)continue;
   if(!row.id||!Number.isSafeInteger(row.at))throw Error('Invalid game record');
   if(row.at<start||row.at>=end||row.at>stamp||seen.has(row.id))continue;
   seen.add(row.id);
   const cents=Math.round(row.profit*100);
   if(!Number.isFinite(row.profit))throw Error('Invalid game result');
   if(generic){
    p.poker=safePlus(p.poker,cents);
    if(p.poker===null)throw Error('Invalid poker result');
    continue;
   }
   if(safePlus(p.net[key],cents)===null)throw Error('Invalid game result');
   p.net[key]+=cents;
   p.recorded.add(key);
  }
  if(!page.hasMore)break;
  cursor=page.nextCursor;
  if(typeof cursor!=='string'||!cursor||cursors.has(cursor))throw Error('Incomplete game history');
  cursors.add(cursor);
 }while(true);
 const players=report.players.map(p=>{
  const {net,recorded,poker}=accounts.get(p.uid);
  const known=netKeys.reduce((n,key)=>safePlus(n,key==='fiveOResult'&&Object.hasOwn(p,key)?p[key]:net[key]),0);
  // Older logs can carry just "poker". An unexplained balance does not
  // establish that an absent variant was played for exactly zero chips.
  const reconciled=known!==null&&safePlus(known,poker)===p.result;
  for(const key of netKeys)if(!recorded.has(key)&&(!reconciled||poker!==0&&/^(nlh|omaha[4567]|pineapple|dc)Net$/.test(key)))net[key]=null;
  return {...p,cardNet:net};
 });
 return {...data,legacyReport:{...report,players}};
}

"""

def apply(jsString):
    s = jsString

    def change(old, new, expected=1):
        nonlocal s
        n = s.count(old)
        if n != expected:
            raise ValueError(f"Settlement source changed: expected {expected}, saw {n} for {old[:64]!r}")
        s = s.replace(old, new)

    start = s.index('// POKERTEN separate OFC and Durak net columns')
    end = s.index('function reportModel(data,userId){', start)
    change(s[start:end], MODEL)
    change("money('pokerResult','Poker',16)", "money('pokerResult','Poker / Other',18)")
    change("fiveOResult:p.fiveOResult??0,result:p.result", "result:p.result")
    change("result:0,ofcNet:0,durakNet:0,rake:0", "result:0,...emptyGames(0),rake:0")
    change(" const byId=new Map(),groups=new Map();", """ // The settlement split is authoritative. Assign the pair's total once,
 // even if that player has multiple sessions under the same agent.
 if(staff&&Array.isArray(data.tournamentSettlement?.rows)){
  const pairs=new Map(),pair=(agent,id)=>JSON.stringify([agent,id]);
  for(const line of data.tournamentSettlement.rows){
   if(data.role==='agent'&&line.agentId!==userId)continue;
   const id=pair(line.agentId,line.uid);
   pairs.set(id,safePlus(pairs.has(id)?pairs.get(id):0,line.tournamentNet));
  }
  for(const s of segments){
   const id=pair(s.agentId,s.id);
   s.tournamentNet=pairs.has(id)?pairs.get(id):0;
   pairs.delete(id);
  }
 }
 const byId=new Map(),groups=new Map();""")
    change("fiveOResult:sum(rows,'fiveOResult'),...splitGames(rows)", "...cardTotals(rows)", 3)
    change("p.result!==0||p.fiveOResult!==0||p.ofcNet||p.durakNet", "p.result!==0||p.pokerResult!==0||netKeys.some(key=>!!p[key])")
    change("pokerOnlyColumn,fiveOColumn,...gameColumns,resultColumn", "pokerOnlyColumn,...gameColumns,tournamentColumn,fiveOColumn,resultColumn", 4)
    change(" Poker, FIVE-O, Chinese Poker and Durak are included once in total profit / loss. Where a game breakdown is unavailable its result remains in Poker.",
           " Each game result counts once. Tournaments are separate. Missing breakdowns are blank and unclassified amounts remain in Poker / Other.")
    change("completed tournaments and completed FIVE-O matches", "completed tournaments and settled game results", 2)
    change("reportAgency,cardNet,cardTotals,cardHistory};", "reportAgency,cardNet,cardTotals,cardHistory,gameColumns,residual};")
    change("""      ofcNet: 0,
      durakNet: 0,""", """      ...Object.fromEntries(global.ClubculationWorkbook.gameColumns.map(c=>[c.key,0])),
      pokerResult: 0,""")
    change("""      player.ofcNet = addCents(player.ofcNet,cards.ofcNet);
      player.durakNet = addCents(player.durakNet,cards.durakNet);
      player.active ||= !!(cards.ofcNet || cards.durakNet);""", """      for (const {key} of global.ClubculationWorkbook.gameColumns) {
        player[key] = addCents(player[key],cards[key]);
        player.active ||= !!cards[key];
      }
      if (!data.tournamentSettlement) {
        player.tournamentNet = addCents(player.tournamentNet,cards.tournamentNet);
        player.active ||= !!cards.tournamentNet;
      }
      player.active ||= !!cards.fiveOResult;""")
    change("player.fiveOResult, values?.fiveOResult ?? 0", "player.fiveOResult, cards.fiveOResult")
    change("      const adjusted = applyRowEdit(part,", """      part.pokerResult = global.ClubculationWorkbook.residual(part);
      const adjusted = applyRowEdit(part,""")
    change("'originalResult', 'result', 'ofcNet', 'durakNet', 'fiveOResult'", "'originalResult', 'result', ...global.ClubculationWorkbook.gameColumns.map(c=>c.key), 'fiveOResult'")
    change("    cashTotal = rows.reduce((sum, p) => addCents(sum, p.cashRake), 0);", """    for (const row of rows) row.pokerResult = global.ClubculationWorkbook.residual(row);
    cashTotal = rows.reduce((sum, p) => addCents(sum, p.cashRake), 0);""")
    return s
