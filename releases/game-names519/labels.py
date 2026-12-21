"""Apply display-only labels to the release 518 clients. Fail on any unexpected template."""
from hashlib import sha256
from pathlib import Path
import json
from casino519 import HEBREW_TITLES, patch_casino
from rummy519 import OLD, BASE, patch_rummy

HERE = Path(__file__).resolve().parent

def patch(root: Path, is_web: bool):
    page = root / 'index.html'
    html = page.read_bytes().decode()
    def sub(before, after, count=1):
        nonlocal html
        assert html.count(before) == count, (root, before, html.count(before))
        html = html.replace(before, after)
    def wrap(expr, wrapper='gameName519', count=1):
        sub(expr, wrapper+'('+expr+')', count)

    if is_web:
        sub('name="app-version" content="518"', 'name="app-version" content="519"')
        sub('app-update.js?v=518','app-update.js?v=519')
    head = 'const variantLabel = (gt, s) => {'
    sub(head, (HERE/'game-names.js').read_text() + head)
    sub('</head>', '<style id="game-names519">'+(HERE/'game-names.css').read_text()+'</style>\n</head>')

    # WORLD and club category buttons, including their accessible names.
    wrap('ptL518.t(n)',count=2)
    wrap('ptL518.t(g.label)',count=2)
    sub("const unionMemberHostBlocked=unionClubContext(clubSettings).unionBadge?.role==='member';",
        "ptL518.useLanguage();\n  const unionMemberHostBlocked=unionClubContext(clubSettings).unionBadge?.role==='member';")
    sub("const casinoLabel=casinoAccess?.setup?'Enable Casino':'CASINO';",
        "const casinoLabel=casinoAccess?.setup?(isHebrew519()?'הפעלת קזינו':'Enable Casino'):gameName519('CASINO');")
    sub("const titles={ultimate:'Ultimate Texas Hold’em',", "const titles=isHebrew519()?"+
        json.dumps(HEBREW_TITLES,ensure_ascii=False,separators=(',',':'))+":{ultimate:'Ultimate Texas Hold’em',")
    sub("changeStack(null)}},ptL518.t(k))", "changeStack(null)}},gameName519(ptL518.t(k)))")
    sub("h('b',null,t.game==='DURAK'?(t.variant==='perevodnoy'?",
        "h('b',null,isHebrew519()?worldName519(t,fmt):t.game==='DURAK'?(t.variant==='perevodnoy'?")
    sub("ptL518.t('Favorite ')+t.game+' '+t.sb+'/'+t.bb",
        "ptL518.t('Favorite ')+gameName519(t.game)+' '+t.sb+'/'+t.bb")
    sub("className:'xt-game'},e.game||'NLH'", "className:'xt-game'},gameName519(e.game||'NLH')")
    sub("['PLO7','Omaha 7','PLO7','Pot limit · 5 max']\n ].filter",
        "['PLO7','Omaha 7','PLO7','Pot limit · 5 max']\n ].map(([id,...text])=>[id,...text.map(gameName519)]).filter")
    sub("'aria-label':'Select '+title,'aria-pressed':ix", "'aria-label':(isHebrew519()?'בחירה במשחק ':'Select ')+title,'aria-pressed':ix")
    wrap("{poker:'Poker',mtt:'Tournaments',ofc:'Chinese Poker',durak:'Durak'}[family]")
    wrap("cash||family==='mtt'?(t.game==='NLH'?'Texas Hold’em':t.game||title):title")
    sub("game==='DURAK' ? 'Durak · '+(spec.variant", "game==='DURAK' ? gameName519('Durak')+' · '+(spec.variant")
    sub("game+' · '+formatShort(spec.sb)", "gameName519(game)+' · '+formatShort(spec.sb)")
    sub("seat.table||game||'WORLD';", "seat.table||gameName519(game)||'WORLD';")

    # Keep canonical game IDs in every event handler, pool key, filter and request.
    sub("game === DC_GAME ? 'DC' : s.tableName || lobbyVariantLabel(game,s)",
        "game === DC_GAME ? gameName519('DC') : tableName519(s,game)")
    sig = "gt === 'Dealer Choice' ? 'DC' : gt === 'Omaha 4' ? (settings?.omahaPotLimit === false ? 'NLO4' : 'PLO4') : gt === 'Pineapple' ? 'Pineapple' : variantLabel(gt, settings)"
    sub(sig+';', "gameName519("+sig+");"+"""
  const tableName519 = (s,gt) => {
    const value=lobbyVariantLabel(gt,s);
    if(!s.tableName)return value;
    if(isHebrew519() && [value,gameName519(gt)].includes(gameName519(s.tableName)))return value;
    return displayAlias519(s.tableName,gt);
  };""")
    sub("lobbyVariantLabel(v)+' tables'","isHebrew519()?'שולחנות '+lobbyVariantLabel(v):lobbyVariantLabel(v)+' tables'")
    sub("displayTableName(s,gt)+' ',formatShort(s.blinds), \"/\", formatShort(s.blinds * 2)",
        "isHebrew519()?gameStakes519(displayTableName(s,gt),formatShort(s.blinds)+'/'+formatShort(s.blinds*2)):displayTableName(s,gt)+' '+formatShort(s.blinds)+'/'+formatShort(s.blinds*2)")
    sub("(table.settings?.tableName||table.settings?.gameType||table.type)+' '+id",
        "(table.settings?.tableName||(isHebrew519()?gameName519(table.settings?.baseGameType||table.settings?.gameType||table.type):table.settings?.gameType||table.type))+' '+id")
    sub("s.spinMode ? '🎡 ' + variantLabel(gt, s) : variantLabel(gt, s)", "(s.spinMode?'🎡 ':'')+gameName519(variantLabel(gt, s))")
    sub('}, variantLabel(gt, s))) : displayTableName','}, gameName519(variantLabel(gt, s)))) : displayTableName')
    sub('}, "DC"), t.players','}, gameName519("DC")), t.players')
    sub("title: pokFilter === 'live' ? ptL518.t('No live tables right now') : ",
        "title: pokFilter === 'live' ? ptL518.t('No live tables right now') : isHebrew519()?'אין כרגע שולחנות פתוחים למשחק '+(pokFilter==='all'?'פוקר':lobbyVariantLabel(pokFilter)) : ")
    sub("t.type==='durak'?'Durak':t.type==='ofc'?'Chinese Poker':s.spinMode?(s.tableName||'Spin & Cash')",
        "t.type==='durak'?gameName519('Durak'):t.type==='ofc'?gameName519('Chinese Poker'):s.spinMode?(s.tableName||gameName519('Spin & Cash'))")
    sub("pokerLobbyGame(t) === DC_GAME) return 'DC · '", "pokerLobbyGame(t) === DC_GAME) return gameName519('DC')+' · '")
    sub("const variant=t.settings?.baseGameType||t.pokerType||'Poker';",
        "const variant=gameName519(t.settings?.baseGameType||t.pokerType||'Poker');")
    sub("? variant+' tournament' :\n    t.settings?.spinMode ? 'Spin & Cash' :", "? (isHebrew519()?'טורניר '+variant:variant+' tournament') :\n    t.settings?.spinMode ? gameName519('Spin & Cash') :")
    sub("}, \""+r"\uD83C\uDFA1"+" Spin & Cash\", spinTables.length", "}, '🎡 '+gameName519('Spin & Cash'), spinTables.length")
    sub('"Win up to ", formatShort((Number(s.spinBuyIn)',"isHebrew519()?lobbyVariantLabel(gt,s)+' · זכייה עד ':'Win up to ', formatShort((Number(s.spinBuyIn)")
    wrap("tor.game==='poker'?(tor.pokerType||'NLH'):GAME_LABEL(tor.game)")
    sub("'FREEROLL · ':'',tor.pokerType||'NLH',' · '","'FREEROLL · ':'',gameName519(tor.pokerType||'NLH'),' · '")

    sub('''className:'dc-lobby-heading'},"DC · Dealer’s Choice"''', """className:'dc-lobby-heading'},gameName519("DC · Dealer’s Choice")""")
    sub('g === DC_GAME ? DC_LABEL : g ===', 'isHebrew519()?gameName519(g):g === DC_GAME ? DC_LABEL : g ===')
    sub("ptL518.t('Open ') + gameLabel + ' · '", "ptL518.t('Open ') + gameName519(gameLabel) + ' · '")
    sub("React.createElement('option',{value:DC_GAME},DC_LABEL)", "React.createElement('option',{value:DC_GAME},gameName519(DC_LABEL))")
    sub('''g === 'Omaha 7' ? 'OMAHA 7 · PLO7' : g, " (", GAME_CARDS[g], " cards)"''',
        '''isHebrew519()?gameName519(g):g === 'Omaha 7' ? 'OMAHA 7 · PLO7' : g, " (", GAME_CARDS[g], isHebrew519()?' קלפים)':" cards)"''')
    sub("showHistory ? 'No completed tournaments.' : 'No active tournaments right now. '",
        "isHebrew519()?(showHistory?'אין טורנירים שהסתיימו.':'אין כרגע טורנירים פעילים. '):showHistory ? 'No completed tournaments.' : 'No active tournaments right now. '")
    sub("function group(name,k,choices){\n  return h('div',{className:'fo-group'", '''function group(name,k,choices){
  if(isHebrew519()){
   name=({jokers:'חפיסה',doubleHidden:'קלפים מוסתרים',bestOf:'סדרה'})[k]||name;
   const text={'2 Jokers':'2 ג׳וקרים','5th':'חמישי','3rd + 5th':'שלישי וחמישי','Single':'משחק יחיד'};
   choices=choices.map(([v,n])=>[v,text[n]||n]);
  }
  return h('div',{className:'fo-group' ''')
    sub("const unit=world?'WORLD':'club';","const unit=world?'WORLD':isHebrew519()?'קלאב':'club';")
    sub("plain))return plain;", "plain))return t.tournament?.name?plain:displayAlias519(plain,variant);")
    sub("h('option',{key:k,value:k},names[k]||k)", "h('option',{key:k,value:k},gameName519(names[k]||k))")
    sub("h('h3',null,names[k]||k)", "h('h3',null,gameName519(names[k]||k))")

    # Club unions use a different renderer. Pass a display function separately from the filter key.
    unionfile='assets/js/poker-union-tables.js'
    script=(root/unionfile).read_text()
    changes=[
        ('tables,tableGame,variant,call', 'tables,tableGame,displayName519=(gt,name)=>name||gt,variant,call'),
        ("const game=t=>dc(t)?'DC':gameOf(t);", "const game=t=>displayName519(dc(t)?'DC':gameOf(t));"),
        ("const name=t=>dc(t)?'DC':t.settings?.tableName||t.settings?.name||game(t);",
         "const name=t=>dc(t)?game(t):displayName519(gameOf(t),t.settings?.tableName||t.settings?.name);"),
        ('},"DC · Dealer’s Choice")','},displayName519("DC · Dealer’s Choice"))')]
    for a,b in changes:
        assert script.count(a)==1, a
        script=script.replace(a,b)
    (root/unionfile).write_text(script)
    sub(unionfile+'?v=499',unionfile+'?v=519-'+sha256(script.encode()).hexdigest()[:12])
    sub("tableGame:pokerLobbyGame,variant:pokFilter","tableGame:pokerLobbyGame,displayName519:(gt,name)=>name?displayAlias519(name,gt):gameName519(gt),variant:pokFilter")

    # Specialty games and variants in both table lists.
    sub("title: t.settings?.variant==='classic'?'OFC · Classic':'OFC · Joker'",
        "title: isHebrew519()?'פוקר סיני · '+(t.settings?.variant==='classic'?'קלאסי':'ג׳וקר'):t.settings?.variant==='classic'?'OFC · Classic':'OFC · Joker'")
    sub(" / 10))) + ' / point',"," / 10))) + (isHebrew519()?' לנקודה':' / point'),")
    sub("title:(transfer?'Transfer':'Classic')+' · '+deck+' cards'",
        "title:isHebrew519()?'דוראק '+(transfer?'העברות':'קלאסי')+' · '+deck+' קלפים':(transfer?'Transfer':'Classic')+' · '+deck+' cards'")
    sub("s.bluffEnabled||s.bluff?'Bluff enabled':''","s.bluffEnabled||s.bluff?(isHebrew519()?'בלוף מותר':'Bluff enabled'):''")
    sub("'FIVE-O · '+fmt(", "gameName519('FIVE-O')+' · '+fmt(",3)
    sub("'aria-label':'Favorite FIVE-O '+n","'aria-label':isHebrew519()?'פייב או במועדפים '+n:'Favorite FIVE-O '+n")
    sub("'aria-label':'FIVE-O tables'", "'aria-label':isHebrew519()?'שולחנות פייב או':'FIVE-O tables'")
    sub("h('strong',null,'FIVE-O'),h('span',null,'Heads up · '", "h('strong',null,gameName519('FIVE-O')),h('span',null,(isHebrew519()?'ראש בראש · ':'Heads up · ')")
    sub(":'Connecting to FIVE-O…'",":isHebrew519()?'מתחבר לפייב או…':'Connecting to FIVE-O…'")

    client=patch_rummy(root)
    sub(OLD,client)
    sub(BASE,sha256((root/client).read_bytes()).hexdigest())
    patch_casino(root)
    page.write_bytes(html.encode())
    return client
