"""Settlement summary presentation. Reuse the existing authorized report only."""
from hashlib import sha256
import settlementmodel, casinocols

work='assets/js/clubculation-498.js'
ledger='assets/js/poker-settlement-ui.js'

def modified(is_web):
    return [work,ledger]

style="""<style id="pt-summary516">
#cc-player-summary .cc-summary-scroll{overscroll-behavior-x:contain;scrollbar-color:#357a73 #e6efeb;isolation:isolate}
#cc-player-summary .cc-summary-scroll table{border-collapse:separate;border-spacing:0;table-layout:auto}
#cc-player-summary .cc-summary-scroll thead th{white-space:nowrap;min-width:5em}
#cc-player-summary .cc-summary-scroll tr>th:first-child{position:sticky;inset-inline-start:0;z-index:1;min-width:clamp(96px,24vw,180px);max-width:clamp(110px,27vw,240px);box-shadow:3px 0 7px -4px #172e3870}
#cc-player-summary .cc-summary-scroll tbody tr>th:first-child{background:white!important}
#cc-player-summary .cc-summary-scroll tbody tr:nth-child(even)>th:first-child{background:#eff4f2!important}
#cc-player-summary .cc-summary-scroll tfoot tr>th:first-child{background:#d9eee6!important}
#cc-player-summary .cc-summary-scroll thead th.cc-casino-game{background:#234c61!important}
#cc-player-summary .cc-summary-scroll thead th.cc-casino-cell{background:#19394c!important}
#cc-player-summary .cc-summary-scroll thead th:nth-child(2){background:#09675e!important}
</style>"""

def render(s):
    def one(a,b):
        nonlocal s
        if s.count(a)!=1:
            raise ValueError('Unknown summary layout near '+a[:70])
        s=s.replace(a,b)
    def between(a,b,repl):
        first=s.index(a)
        last=s.index(b,first)
        one(s[first:last],repl)
    between('    const fiveONet=rows.reduce','    const direction =',"""    const columns = global.ClubculationWorkbook.gameColumns;
    const ordered = [...columns.filter(c=>c.key==='rummyNet'),...columns.filter(c=>c.key!=='rummyNet'),
      {key:'pokerResult',label:'Poker / Other'},{key:'tournamentNet',label:'Tournament'}];
    const gameCells = record => ordered.map(c=>React.createElement('td',{key:c.key},
      React.createElement('bdi',{dir:'ltr'},summaryMoney(record[c.key]??null))));
""")
    between('    React.createElement("th",{scope:"col"},split?"Poker cash":"Poker"),','split && /*#__PURE__*/React.createElement(React.Fragment',
            """    ordered.map(c=>React.createElement("th",{key:c.key,scope:"col"},c.label)), """)
    one('''}, "Tournament"), /*#__PURE__*/React.createElement("th", {
      scope: "col"
    }, "Tournament rake"''','''}, "Tournament rake"''')
    one('money(pokerOnly(row,split)), money(row.ofcNet), money(row.durakNet),','gameCells(row),')
    one("money(row.tournamentNet), money(row.tournamentRake,", "money(row.tournamentRake,")
    between('money(rows.reduce((n,p)=>addCents(n,pokerOnly(p,split)),0)),','casino.owner && React.createElement("td",null,matched?',
            """gameCells(gameTotals),
    split && React.createElement(React.Fragment,null,money(cashTotal),money(tournamentRake)), money(gameTotals.fiveOResult), """)
    one('Loading Chinese Poker and Durak details…','Loading results by game…')
    one('Game breakdown unavailable. These games remain in Poker. Refresh to retry.',
        'Game breakdown unavailable. Unclassified amounts remain in Poker / Other. Refresh to retry.')
    # A4 horizontal bands share a player column; row blocks repeat across each band.
    one(".filter(c=>casino||c.title!=='CASINO');",
        ".filter(c=>casino||c.title!=='CASINO'&&!headers[c.i].classList.contains('cc-casino-game'));")
    one('const first=cols.length>6?200:248, cw=(1112-first)/(cols.length-1);',"""const first=188,bandCount=Math.ceil((cols.length-1)/8);
 const span=Math.ceil((cols.length-1)/bandCount);
 let begin,end,cw;""")
    one('  cells.forEach((cell,i)=>{',"""  [cells[0],...cells.slice(begin,end)].forEach((cell,i)=>{""")
    one("||i>=cols.length-2,i>0);","||i+begin-1>=cols.length-2,i>0);")
    one('const count=Math.max(1,Math.ceil(rows.length/13)),','const blocks=Math.max(1,Math.ceil(rows.length/13)),count=blocks*bandCount,')
    one(" for(let p=0;p<count;p++){\n  rect(0,0,1200,848,'white');",""" for(let p=0;p<count;p++){
  const band=p%bandCount,block=Math.floor(p/bandCount);
  begin=1+band*span;end=Math.min(begin+span,cols.length);cw=(1112-first)/(end-begin);
  rect(0,0,1200,848,'white');""")
    one("text('Player settlement',65,43,", "text('Player settlement   ·   '+(band+1)+' / '+bandCount,65,43,")
    one('rows.slice(p*13,p*13+13)', 'rows.slice(block*13,block*13+13)')
    one('if(p===count-1&&totals){','if(block===blocks-1&&totals){')
    one("   text(casino==='period'?'All games + rake':'Total result + rake',","   if(p===count-1)text(casino==='period'?'All games + rake':'Total result + rake',")
    one('   text(sum,600,y+66,','   if(p===count-1)text(sum,600,y+66,')
    return s

def apply(root,is_web):
    index=root/'index.html'
    html=index.read_text()
    assert html.count('</head>')==1
    html=html.replace('</head>',style+'\n</head>')
    for asset in modified(is_web):
        path=root/asset
        tag=asset+'?v='+sha256(path.read_bytes()).hexdigest()[:12]
        assert html.count(tag)==1,tag
        old=path.read_text()
        if asset==work:
            s=casinocols.apply(render(settlementmodel.apply(old)))
        else:
            assert old.count('Bot results are excluded.')==1
            s=old.replace('Bot results are excluded.', 'Only member results are included.')
        path.write_text(s,encoding='utf8',newline='\n')
        html=html.replace(tag,asset+'?v='+sha256(path.read_bytes()).hexdigest()[:12])
    index.write_text(html,encoding='utf8',newline='\n')
