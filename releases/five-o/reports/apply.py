"""Extend the assembled POKERTEN settlement screens and both workbook paths.
'fiveOResult' is a signed, integer-hundredths subset of result. Never re-add it.
"""
from pathlib import Path
import hashlib
import re
import sys

ROOT = Path(__file__).resolve().parent
MARK = "/* FIVE-O settlement breakdown v1 */"
CC = "assets/js/clubculation-480.js"
NATIVE = "assets/js/clubculation-names-47823.js"
UI = "assets/js/poker-settlement-ui.js"
SOURCES = {
    CC:"bb0b885bb583e6e9a015afe1b784d858a846def293ebd54a1d8b7944c024330f",
    NATIVE:"d66947339235eaf66342817a110f6f20b64fda1da17ff9cd97efc483d8a5ea84",
    UI:"089e544bf18ea0d1f8af99ef39ff75cac1ce317920f03985b82312e5af0cea08",
}

def active_cc(html):
    active = [name for name in (CC,NATIVE) if f'src="{name}' in html]
    if len(active)!=1: raise ValueError("Cannot identify active Clubculation client")
    return active[0]

def exact(src, needle, replacement, count=1):
    if src.count(needle) != count:
        raise ValueError(f"Report integration requires {count} occurrences of {needle[:90]!r}, found {src.count(needle)}.")
    return src.replace(needle, replacement)

def workbook(s, compact):
    # Both generated bundles export workbooks. Preserve the host's agent mapping,
    # role filtering and existing result fields while extending the report model.
    def add(old, new, count=1):
        nonlocal s
        s = exact(s, old, new, count)
    colon=":" if compact else ": "
    add("const resultColumn", """const fiveOColumn=money('fiveOResult','FIVE-O',16);
const pokerOnlyColumn=money('pokerResult','Poker',16);
const resultColumn""")
    add("result"+colon+"p.result,", "fiveOResult:p.fiveOResult??0,result"+colon+"p.result,")
    # Get totals from the same rows as profit/loss at every grouping level.
    fmt="result:sum(rows,'result')," if compact else "result: sum(rows, 'result'),"
    add(fmt, "fiveOResult:sum(rows,'fiveOResult'),pokerResult:sum(rows,'result')-sum(rows,'fiveOResult'),"+fmt, 3)
    add("resultColumn,", "pokerOnlyColumn,fiveOColumn,resultColumn,",4)
    add("Profit / loss (chips)", "Total profit / loss")
    add("p.result!==0)" if compact else "p.result !== 0)", "p.result!==0||p.fiveOResult!==0)")
    add("Player rows with zero profit/loss are omitted.", "Rows with zero totals in both Poker and FIVE-O are omitted.")
    add("Positive result = won; negative result = lost.", "Poker and FIVE-O are included once in total profit / loss. A positive result is a win and a negative result is a loss.")
    add("cash-outs and completed tournaments", "cash-outs, completed tournaments and completed FIVE-O matches")
    return s

def office(src):
    pre,end=src.split('})(window);',1)
    s=workbook(pre,True)+'})(window);'+end
    def add(old,new,count=1):
        nonlocal s
        s=exact(s,old,new,count)
    add("cash-outs and completed tournaments", "cash-outs, completed tournaments and completed FIVE-O matches")
    add('      cashRake: 0,','      fiveOResult: 0,\n      cashRake: 0,')
    add('player.result = addCents(player.result, values?.result);', '''player.result = addCents(player.result, values?.result);
      player.fiveOResult = addCents(player.fiveOResult, values?.fiveOResult ?? 0);''')
    add('player.active ||= [values?.result,', 'player.active ||= [values?.fiveOResult, values?.result,')
    add("['originalResult', 'result', 'cashRake'", "['originalResult', 'result', 'fiveOResult', 'cashRake'")
    add("const combinedTotal=addCents(combinedNet,rake);", """const combinedTotal=addCents(combinedNet,rake);
    const fiveONet=rows.reduce((n,r)=>addCents(n,r.fiveOResult),0);
    const pokerOnly=(r,removeTournaments)=>{
      const base=r.originalResult??(r.adjustment?0:null);
      if (r.fiveOResult===null || removeTournaments&&r.tournamentNet===null) return null;
      return addCents(addCents(base,-r.fiveOResult),removeTournaments?-r.tournamentNet:0);
    };""")
    add('))), casino.owner && React.createElement("th",{scope:"col"},"CASINO",',
        '''))), !split && React.createElement("th",{scope:"col"},"Poker"), React.createElement("th",{scope:"col"},"FIVE-O"), casino.owner && React.createElement("th",{scope:"col"},"CASINO",''')
    add('matched?"Combined result":"Poker result"', 'matched?"Combined result":"Poker + FIVE-O"')
    add('row.tournamentNet === null ? null : addCents(row.originalResult ?? (row.adjustment ? 0 : null), -row.tournamentNet)', 'pokerOnly(row,true)')
    add("), casinoBooks.row(casino, row.id, true),", "), !split&&money(pokerOnly(row,false)), money(row.fiveOResult), casinoBooks.row(casino, row.id, true),")
    add("split&&h('td',{colSpan:4},'—'),row(c,p.uid,true)", "h('td',{colSpan:split?5:2},'—'),row(c,p.uid,true)")
    add('}, "Total"), casino.owner && React.createElement("td",null,matched?', '''}, "Total"), !split&&money(rows.reduce((n,r)=>addCents(n,pokerOnly(r,false)),0)), money(fiveONet), casino.owner && React.createElement("td",null,matched?''')
    add('Poker + Casino + poker rake', 'Poker + FIVE-O + Casino + poker rake',2)
    add('Poker result + poker rake','Poker + FIVE-O + poker rake',2)
    return s

def app(src):
    pre,end=src.split('})(window);',1)
    s=workbook(pre,False)+'})(window);'+end
    def add(old,new,count=1):
        nonlocal s
        s=exact(s,old,new,count)
    add('function TableRows({','''function FiveOAmount({entry}) {
    return React.createElement("span",{className:"st-five-o"},"FIVE-O ",React.createElement(Amount,{value:entry.fiveOResult??0,signed:true}));
  }
  function TableRows({''')
    add('React.createElement("th", null, "Table / Tournament"),','React.createElement("th", null, "Table / Tournament"), React.createElement("th",null,"FIVE-O"),')
    add('r.kind === \'tournament\' ? "Tournament" : r.gameType)),','''r.kind === 'tournament' ? "Tournament" : r.gameType==='fiveo'?"FIVE-O":r.gameType)), React.createElement("td",null,r.gameType==="fiveo"||r.fiveOResult?React.createElement(Amount,{value:r.fiveOResult??r.result,signed:true}):"—"),''')
    add('casinoBooks.row(casino,p.playerId,false),','casinoBooks.row(casino,p.playerId,false), React.createElement(FiveOAmount,{entry:p.totals}),')
    add('casinoBooks.row(casino,p.uid,false),','casinoBooks.row(casino,p.uid,false), React.createElement(FiveOAmount,{entry:p}),')
    add('React.createElement("span", null, "Commission ",', 'React.createElement(FiveOAmount,{entry:a}), React.createElement("span", null, "Commission ",',2)
    for key,var in [('Wallet chips','t'),('Hands played','p.totals')]:
        add(f'label: "{key}",', f'label:"FIVE-O", value:{var}.fiveOResult??0, signed:true}}), React.createElement(Metric,{{label: "{key}",')
    for var in ('a','c'):
        hook=f'label: "Rake generated",\n      value: {var}.rake'
        add(hook, f'label:"FIVE-O", value:{var}.fiveOResult??0, signed:true}}), React.createElement(Metric,{{'+hook)
    add("cash-outs and completed tournaments", "cash-outs, completed tournaments and completed FIVE-O matches",2)
    return s

def install(root):
    index = root/'index.html'
    html = index.read_text()
    results = {}
    for path,transform in ((active_cc(html),office),(UI,app)):
        target=root/path
        source=target.read_text()
        if source.startswith(MARK):
            expected=hashlib.sha256(source.encode()).hexdigest()[:12]
            if html.count(f'src="{path}?v={expected}"')!=1:
                raise ValueError(f"Mixed client and report versions for {path}")
            continue
        if hashlib.sha256(target.read_bytes()).hexdigest()!=SOURCES[path]:
            raise ValueError(f"Unexpected {path} source. Check newer settlement changes before patching.")
        updated=MARK+'\n'+transform(source)
        cache=hashlib.sha256(updated.encode()).hexdigest()[:12]
        html,n=re.subn(r'src="'+re.escape(path)+r'(?:\?[^"]*)?"', f'src="{path}?v={cache}"', html)
        if n!=1: raise ValueError(f"Expected one {path} script reference")
        results[target]=updated
    if html!=index.read_text(): results[index]=html
    for path,text in results.items():
        path.write_text(text)
        print(path.relative_to(root))

if __name__=='__main__':
    install(Path(sys.argv[1]))
