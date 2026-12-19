"""Add local Fantasyland sorting without touching the deal, rows or submitted IDs."""
from pathlib import Path
import sys
DIR=Path(__file__).resolve().parent

def apply(html):
    changes=[]
    def change(old,new):
        nonlocal html
        assert html.count(old)==1,old[:82]
        html=html.replace(old,new,1)
        changes.append((old,new))
    def before(anchor,addition):
        change(anchor,addition+anchor)
    original=html
    js=(DIR/'tray.js').read_text()
    css=(DIR/'tray.css').read_text()
    assert '<script' not in (js+css).lower() and '</script' not in (js+css).lower()
    before('</head>','<style id="ofc-tray507">\n'+css+'</style>\n')
    before('// WORLD Chinese Poker only. The version can also change when another seat',js+'\n')
    change(' React.useLayoutEffect(()=>{choose(null);setPlaces({})},[uid,draftKey]);',
           """ const [trayMode507,setTrayMode507]=React.useState(null);
 React.useLayoutEffect(()=>{choose(null);setPlaces({});setTrayMode507(null)},[uid,draftKey]);""")
    before(' async function confirmOFC(){',""" const fantasy507=!!dealKey&&t.need===13&&[14,15,16].includes(pending.length)&&pending.every(c=>c&&!c.hidden);
 const tray507=fantasy507?ofcTray507(discards,trayMode507):discards;
""")
    change("const activeOfc=h('div',{className:'w491-ofc-layout'},","const activeOfc=h('div',{className:'w491-ofc-layout'+(fantasy507?' pt507-fantasy':'')},")
    change("board(me,true),!reviewing&&h('div',{className:'w491-own w491-pending'", """board(me,true),
   fantasy507&&h(OFCSort507,{mode:trayMode507,select:setTrayMode507,scope:editorKey,pointer,disabled:!!drag||paused||busy||expired||!!ofcSending.current||tray507.length<2}),
   !reviewing&&h('div',{className:'w491-own w491-pending'""")
    change('...pending.filter(c=>!placements[c.id]).map(c=>card(c,null,selected===c.id,c.id,turn))',
           '...ofcLines507(tray507,fantasy507&&trayMode507,tray507.map(c=>card(c,null,selected===c.id,c.id,turn)))')
    before("  if(submitting)return 'Confirming…';","  if(reviewing&&!notice&&me&&ofcNext507(byId(me)))return ofcNext507(byId(me));\n")
    # The club hand view is keyed by player, table and hand. Leave ordinary
    # sorting options as they were. A Fantasyland choice lasts for this hand only.
    before("  const [resultView,setResultView] = useState('auto');\n  const [stage, setStage] = useState({});",
           "  const [trayMode507,setTrayMode507] = useState(null);\n")
    change("    const sortedHand = [...handCards].sort((a, b) => sortMode === 'suit'", 
           """    const fantasy507=me.flC>0 && needPlace===13 && [14,15,16].includes(me.pending?.length) && me.pending.every(c=>c&&!c.hidden);
    const sortedHand = fantasy507 ? ofcTray507(handCards,trayMode507) : [...handCards].sort((a, b) => sortMode === 'suit'""")
    change('return React.createElement(React.Fragment, null, React.createElement("div", {\n      className: "pt495-sort',
           """return React.createElement(React.Fragment, null, fantasy507 ? h(OFCSort507,{
      mode:trayMode507,select:setTrayMode507,pointer,warning:foulTM||foulMB,
      scope:JSON.stringify([T.id,T.handN,T.street,T.turnUid]),disabled:!!drag||timeLeft<=0||handCards.length<2
    }) : React.createElement("div", {
      className: "pt495-sort""")
    change('}, sortedHand.map(c => React.createElement("button", {',
           '}, ofcLines507(sortedHand,fantasy507&&trayMode507,sortedHand.map(c => React.createElement("button", {')
    change('}))), handCards.length === 0 && React.createElement("span", {',
           '})))), handCards.length === 0 && React.createElement("span", {')
    change("formatMoney(r.money))), r.hands && React.createElement", 
           """formatMoney(r.money))), r.uid===user.uid && ofcNext507(r) && h('div',{className:'pt507-next',dir:'ltr'},ofcNext507(r)), r.hands && React.createElement""")
    change("'Queens+ up top with no foul = Fantasyland! Next hand you get 14-16 cards at once.'",
           """'A valid Rainbow top row earns Fantasyland from a regular hand. QQ gets 14 cards, KK gets 15, and AA or three of a kind gets 16.', 'To stay in Fantasyland, make three of a kind on top or four of a kind or a straight flush on the bottom, with no foul. Each repeat gives 14 cards. The rainbow also appears for QQ or better on top even when the next deal is regular.', 'In Fantasyland, 789 sorts your hand by suit and 777 groups matching ranks. Neither changes your board.'""")
    revert=html
    for old,new in reversed(changes):
        assert revert.count(new)==1
        revert=revert.replace(new,old,1)
    assert revert==original
    return html

if __name__=='__main__':
    target=Path(sys.argv[1])
    target.write_bytes(apply(target.read_bytes().decode()).encode())
