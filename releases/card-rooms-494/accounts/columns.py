"""Add read-only per-game net breakdowns to the currently referenced club report."""
from pathlib import Path
from hashlib import sha256

ASSET = "assets/js/clubculation-498.js"
MARKER = "// POKERTEN separate OFC and Durak net columns"

# A session result has already had rake applied. Never sum this display-only
# breakdown into the official result, payouts, commissions or balances.
MODEL = r"""
// POKERTEN separate OFC and Durak net columns
const gameColumns=[money('ofcNet','Chinese Poker',20),money('durakNet','Durak',16)];
function cardTotals(rows){
 const total=key=>rows.every(r=>Number.isSafeInteger(r[key]))&&Number.isSafeInteger(sum(rows,key))?sum(rows,key):null;
 return {ofcNet:total('ofcNet'),durakNet:total('durakNet')};
}
function splitGames(rows){
 const cards=cardTotals(rows);
 const pokerResult=sum(rows,'result')-sum(rows,'fiveOResult')-(cards.ofcNet??0)-(cards.durakNet??0);
 return {...cards,pokerResult};
}
function cardNet(entry,legacy){
 const missing={ofcNet:null,durakNet:null};
 if(legacy)return entry.cardNet||missing;
 if(!Array.isArray(entry.rows))return missing;
 const net={ofcNet:0,durakNet:0};
 let check=0;
 for(const row of entry.rows){
  if(!Number.isSafeInteger(row.result))return missing;
  check+=row.result;
  if(row.kind==='tournament')continue;
  const game=String(row.gameType||'').trim().toLowerCase();
  if(game==='ofc'||game==='durak')net[game+'Net']+=row.result;
 }
 if(!Number.isSafeInteger(check)||check!==entry.totals?.result||!Object.values(net).every(Number.isSafeInteger))return missing;
 return net;
}

// Old date reports carry only one combined result. Read their breakdown using
// the same staff-scoped, paginated history as the club CSV. Never combine
// journal rows and gameLog, and never expose partially loaded page totals.
async function cardHistory(data,clubId,call,current){
 const report=data.legacyReport;
 const start=data.dateRange?.fromAt??data.cycle?.startAt;
 const end=data.dateRange?.toAt??data.cycle?.endAt??Infinity;
 const stamp=report.asOf;
 if(!Number.isSafeInteger(start)||start>=end||!Number.isSafeInteger(stamp))throw Error('Unknown report dates');
 const accounts=new Map(report.players.map(p=>[p.uid,{ofcNet:0,durakNet:0}]));
 const cursors=new Set(),seen=new Set();
 let cursor;
 do{
  if(!current())return null;
  const page=await call('pkClubDirectory',{clubId,reportSection:'gameLog',pageSize:200,...(cursor?{cursor}:{})});
  if(!current())return null;
  if(!Array.isArray(page?.records)||typeof page.hasMore!=='boolean')throw Error('Invalid game history');
  for(const row of page.records){
   if(row.game!=='ofc'&&row.game!=='durak')continue;
   const p=accounts.get(row.uid);
   if(!p||row.clubId!==clubId||row.rakeSource==='bot'||row.isBot||row.uid.startsWith('bot_'))continue;
   if(!row.id||!Number.isSafeInteger(row.at))throw Error('Invalid card record');
   if(row.at<start||row.at>=end||row.at>stamp||seen.has(row.id))continue;
   seen.add(row.id);
   const cents=Math.round(row.profit*100),key=row.game+'Net';
   if(!Number.isFinite(row.profit)||!Number.isSafeInteger(cents)||!Number.isSafeInteger(p[key]+cents))throw Error('Invalid card result');
   p[key]+=cents;
  }
  if(!page.hasMore)break;
  cursor=page.nextCursor;
  if(typeof cursor!=='string'||!cursor||cursors.has(cursor))throw Error('Incomplete game history');
  cursors.add(cursor);
 }while(true);
 return {...data,legacyReport:{...report,players:report.players.map(p=>({...p,cardNet:accounts.get(p.uid)}))}};
}
"""

def report_js(js):
    if MARKER in js:
        return js

    def change(old,new,count=1):
        nonlocal js
        if js.count(old)!=count:
            raise ValueError(f"Expected {count} matches for {old!r}, got {js.count(old)}")
        js=js.replace(old,new)

    change("function reportModel(data,userId){",MODEL+"\nfunction reportModel(data,userId){")
    change("ClubculationWorkbook={buildReport,downloadReport,reportAgency}", "ClubculationWorkbook={buildReport,downloadReport,reportAgency,cardNet,cardTotals,cardHistory}")
    change("id:p.uid,name:p.name,agentId:agency", "id:p.uid,name:p.name,...cardNet(p,true),agentId:agency")
    change("...p.totals,hands:handCount(", "...p.totals,...cardNet(p,false),hands:handCount(",2)
    change("result:0,rake:0,hands:0,games:0,handStatus:", "result:0,ofcNet:0,durakNet:0,rake:0,hands:0,games:0,handStatus:")
    change("pokerResult:sum(rows,'result')-sum(rows,'fiveOResult'),", "...splitGames(rows),",3)
    change(",resultColumn,", ",...gameColumns,resultColumn,",4)
    change("p.result!==0||p.fiveOResult!==0)", "p.result!==0||p.fiveOResult!==0||p.ofcNet||p.durakNet)")
    change("Rows with zero totals in both Poker and FIVE-O are omitted.", "Rows with zero results in every game are omitted.")
    change("Poker and FIVE-O are included once in total profit / loss.", "Poker, FIVE-O, Chinese Poker and Durak are included once in total profit / loss. Where a game breakdown is unavailable its result remains in Poker.")
    change("      cashRake: 0,", "      cashRake: 0,\n      ofcNet: 0,\n      durakNet: 0,")
    change("      player.result = addCents(player.result, values?.result);", """      const cards = global.ClubculationWorkbook.cardNet(entry,data.legacy);
      player.ofcNet = addCents(player.ofcNet,cards.ofcNet);
      player.durakNet = addCents(player.durakNet,cards.durakNet);
      player.active ||= !!(cards.ofcNet || cards.durakNet);
      player.result = addCents(player.result, values?.result);""")
    change("['originalResult', 'result', 'fiveOResult'", "['originalResult', 'result', 'ofcNet', 'durakNet', 'fiveOResult'")
    change("    const split = data.tournamentSettlement;", """    const split = data.tournamentSettlement;
    const gameTotals = global.ClubculationWorkbook.cardTotals(rows);""")
    change('const base=r.originalResult??(r.adjustment?0:null);',
           'const base=addCents(r.originalResult??(r.adjustment?0:null),-(r.ofcNet??0)-(r.durakNet??0));')
    change('}, "Player"), split &&', '''}, "Player"),
    React.createElement("th",{scope:"col"},split?"Poker cash":"Poker"),
    React.createElement("th",{scope:"col"},"Chinese Poker"), React.createElement("th",{scope:"col"},"Durak"), split &&''')
    change('React.createElement("th", {\n      scope: "col"\n    }, "Cash"), /*#__PURE__*/', '')
    change('!split && React.createElement("th",{scope:"col"},"Poker"), ', '')
    change('matched?"Combined result":"Poker + FIVE-O"', 'matched?"Combined result":"Total result"')
    change('}, "Edited")), split &&', '}, "Edited")), money(pokerOnly(row,split)), money(row.ofcNet), money(row.durakNet), split &&')
    change("money(pokerOnly(row,true)), ","")
    change("!split&&money(pokerOnly(row,false)), ","")
    change("h('td',{colSpan:split?5:2},'—'),row(c,p.uid,true)", "h('td',{colSpan:split?7:4},'—'),row(c,p.uid,true)")
    change('colSpan: split ? 5 : 1\n    }, "Total"), !split&&money(rows.reduce((n,r)=>addCents(n,pokerOnly(r,false)),0)), money(fiveONet),', '''colSpan: 1
    }, "Total"), money(rows.reduce((n,p)=>addCents(n,pokerOnly(p,split)),0)),
    money(gameTotals.ofcNet), money(gameTotals.durakNet),
    split && React.createElement(React.Fragment,null,money(cashTotal),
      money(rows.reduce((n,p)=>addCents(n,p.tournamentNet),0)),money(tournamentRake)), money(fiveONet),''')
    change('Poker + FIVE-O + Casino + poker rake', 'All games + rake',2)
    change('Poker + FIVE-O + poker rake', 'Total result + rake',2)
    # Reports continue to work if an older server cannot provide an authorized breakdown.
    change('''            setState({
              scope,
              data: d
            });''','''            const needsHistory=d.legacy&&!d.needsPeriodStart&&d.legacyReport?.players?.length;
            if(!needsHistory) setState({scope,data:d});
            else {
              const current=()=>alive && global.fb?.auth?.currentUser?.uid===user.uid;
              setState({scope,data:d,cardLoading:true});
              try {
                const detailed=await global.ClubculationWorkbook.cardHistory(d,clubId,call,current);
                if(current()&&detailed)setState({scope,data:detailed});
              } catch {
                if(current())setState({scope,data:d,cardError:true});
              }
            }''')
    change('''    }, "Back to management"))), fresh?.error ?''', '''    }, "Back to management"))),
    (fresh?.cardLoading||fresh?.cardError)&&React.createElement("p",{role:"status",className:"cc-panel"},
       fresh.cardLoading?"Loading Chinese Poker and Durak details…":"Game breakdown unavailable. These games remain in Poker. Refresh to retry."),
    fresh?.error ?''')
    return js

def patch(root:Path,is_web:bool)->set[str]:
    root=Path(root)
    index=root/"index.html"
    html=index.read_text()
    old="assets/js/"+("clubculation-480.js" if is_web else "clubculation-names-47823.js")
    target=root/ASSET
    source=(root/old).read_text()
    out=report_js(source)
    def tag(path, body):
        return '<script src="'+path+'?v='+sha256(body.encode()).hexdigest()[:12]+'"></script>'
    before=tag(old,source)
    after=tag(ASSET,out)
    if html.count(after)==1 and before not in html and target.exists() and target.read_text()==out:
        return set()
    if html.count(before)!=1 or after in html:
        raise ValueError("Check the current CLUBCULATION asset before patching")
    target.write_text(out)
    index.write_text(html.replace(before,after))
    return {"index.html",ASSET}
