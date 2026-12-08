"""Patch the lobby components in the live web shell."""
def once(src, old, new):
    if src.count(old) != 1:
        raise ValueError('Unexpected lobby source near '+old[:60])
    return src.replace(old,new)

def apply(page):
    page=once(page,"  const ALL_POKER_VARIANTS = ['NLH',", """  const lobbyGame = settings => settings?.isDealerChoice ? 'Dealer Choice' : settings?.baseGameType || 'NLH';
  const displayTableName = (s,game) => game === 'Dealer Choice' && (!s.tableName || s.tableName === s.baseGameType || s.tableName === 'NLH') ? 'DC' : s.tableName || lobbyVariantLabel(game,s);
  const ALL_POKER_VARIANTS = ['NLH', 'Dealer Choice',""")
    page=once(page,"const lobbyVariantLabel = (gt, settings) => gt === 'Omaha 4'", "const lobbyVariantLabel = (gt, settings) => gt === 'Dealer Choice' ? 'DC' : gt === 'Omaha 4'")
    page=once(page,"((t.settings || {}).baseGameType || 'NLH') === v","lobbyGame(t.settings) === v")
    page=once(page,"((t.settings || {}).baseGameType || 'NLH') === pokFilter","lobbyGame(t.settings) === pokFilter")
    page=once(page,"  const shownPoker = (pokFilter", "  const filteredPoker = (pokFilter")
    page=once(page,"  const durakTables = tables.filter","  const shownPoker = [...filteredPoker.filter(t=>!t.settings?.isDealerChoice),...filteredPoker.filter(t=>t.settings?.isDealerChoice)];\n  const durakTables = tables.filter")
    page=once(page,'tp.settings.spinMode ? "spin" : tp.settings.baseGameType || "NLH"', 'tp.settings.spinMode ? "spin" : lobbyGame(tp.settings)')
    page=once(page,"const variantStyle = gt =>", """VARIANT_STYLE['Dealer Choice'] = {...VARIANT_STYLE['NLH'],hue:'#2dd4bf',spine:'linear-gradient(180deg,#2dd4bf,#0f766e)'};
const variantStyle = gt =>""")
    begin='}, shownPoker.map(t => {'
    end='  }), shownPoker.length === 0'
    a,b=page.split(begin)
    rows,c=b.split(end,1)
    rows=once(rows,"const gt = s.baseGameType || 'NLH';","const gt = lobbyGame(s);")
    rows=once(rows,'return React.createElement("div", {','''return React.createElement(React.Fragment,{key:t.docId},
      s.isDealerChoice && (index===0 || !shownPoker[index-1].settings?.isDealerChoice) && React.createElement('h3',{className:'dc-lobby-heading'},"DC · Dealer’s Choice"),
      React.createElement("div", {''')
    rows=once(rows,'gt.includes("6")?', 'gt==="Dealer Choice"?"#2dd4bf":gt.includes("6")?')
    rows=rows.replace('(s.tableName||variantLabel(gt,s))','displayTableName(s,gt)').replace('(s.tableName||lobbyVariantLabel(gt,s))','displayTableName(s,gt)').replace('s.tableName || variantLabel(gt, s)','displayTableName(s,gt)')
    tail='    }))));'
    if not rows.rstrip().endswith(tail): raise ValueError('Lobby row terminator changed')
    rows=rows.rstrip()[:-len(tail)]+'    })))));\n'
    page=a+'}, shownPoker.map((t,index) => {'+rows+end+c
    page=once(page,'href="assets/css/lobby-game-colors.css?v=397"', 'href="assets/css/lobby-game-colors.css?v=457"')
    return once(page,'src="assets/js/poker-union-tables.js?v=435"', 'src="assets/js/poker-union-tables.js?v=457"')

def union(src):
    src=once(src,"const name=t=>t.settings?.tableName||t.settings?.name||t.settings?.baseGameType||'Cash table';","""const game=t=>t.settings?.isDealerChoice?'DC':t.settings?.baseGameType||'NLH';
    const name=t=>t.settings?.isDealerChoice&&(!t.settings.tableName||t.settings.tableName===t.settings.baseGameType)?'DC':t.settings?.tableName||t.settings?.name||game(t);""")
    src=once(src,"partner.map(t=>h('li',{key:t.id||t.docId,className:'pu-row'},","""[...partner.filter(t=>!t.settings?.isDealerChoice),...partner.filter(t=>t.settings?.isDealerChoice)].map((t,index,all)=>h('li',{key:t.id||t.docId,className:'pu-row','data-lobby-game':t.settings?.isDealerChoice?'Dealer Choice':undefined},
        t.settings?.isDealerChoice&&(index===0||!all[index-1].settings?.isDealerChoice)&&h('h4',{className:'dc-lobby-heading'},"DC · Dealer’s Choice"),""")
    return once(src,"+' · '+(t.settings?.baseGameType||'NLH')+' · '","+' · '+game(t)+' · '")

def colors(src):
    src=once(src,'.additional-table-grid [data-lobby-game="Dealer Choice"]',''' :is(.club-lobby,.additional-table-grid) [data-lobby-game="Dealer Choice"]'''.strip())
    return src+"""
.club-lobby .dc-lobby-heading {color:#2dd4bf;font-weight:750;font-size:1rem;line-height:1.35;margin:12px 0 2px;grid-column:1/-1;}
.club-lobby .pu-row[data-lobby-game="Dealer Choice"] {border-inline-start:3px solid #2dd4bf;flex-wrap:wrap;}
.club-lobby .pu-row .dc-lobby-heading {flex-basis:100%;margin:0;}
"""
