"""Apply only to the two release-511 documents checked by build.py."""
from pathlib import Path
import sys
import god, logo
base=Path(__file__).resolve().parent

def apply(s):
    def sub(a,b,n=1):
        nonlocal s
        if s.count(a)!=n:raise ValueError('Unexpected Durak client markup near '+a[:56])
        s=s.replace(a,b)
    sub('</head>', '<style id="pt512-durak">\n'+(base/'durak.css').read_text()+'</style>\n</head>')
    anchor='function Card495({c}){'
    sub(anchor,(base/'durak.js').read_text()+'\n'+anchor)
    sub("  const trumpCol = SUIT_COLORS[T.trumpSuit] || '#f8fafc';\n","")
    sub("""    h('span',null,'Trump ',h('b',{className:'durak-trump-card'},T.trumpCard&&T.deck.length?T.trumpCard.val:'',T.trumpSuit||'—')),
    h('span',null,'Stock ',h('b',null,T.deck.length)),h('span',null,'Discard ',h('b',null,T.discard||0)),
    h('span',null,cardChips502(T.pot,'stock'),'Pot ',h('b',null,formatShort(T.pot||0)))),""",
    """    h('div',{className:'pt512-lead'},h(DurakTrump512,{card:T.trumpCard,suit:T.trumpSuit,stock:T.deck.length}),h('small',null,'Trump')),
    h('div',null,h('small',null,'Stock'),h('b',null,T.deck.length)),
    h('div',null,h('small',null,'Discard'),h('b',null,T.discard||0)),
    h('div',null,h('small',null,'Pot'),h('b',null,cardChips502(T.pot,'stock'),formatShort(T.pot||0)))),""")
    sub("t.trump?card(t.trump,null,false,'trump'):t.trumpSuit?h('b',{className:'w491-trump-suit'},t.trumpSuit):null","h(DurakTrump512,{card:t.trump,suit:t.trumpSuit,stock:t.stock})")
    sub("""    className: "durak-hand",
    "data-long-hand":(me.cards||[]).length>8,
    style:{"--hand-columns":Math.ceil((me.cards||[]).length/2)},""","""    className: "durak-hand pt512-hand",
    "data-rows":Math.max(1,Math.ceil((me.cards||[]).length/10)),
    "aria-label":"Your cards",""")
    sub("  }, [...(me.cards || [])].sort((a, b) => (a.suit === T.trumpSuit","  }, durakTray512([...(me.cards || [])].sort((a, b) => (a.suit === T.trumpSuit")
    sub("T.trumpSuit ? 100 : 0) + b.v)).map((c, ci) => {","T.trumpSuit ? 100 : 0) + b.v)),(c, ci, pose) => {")
    sub("""        touchAction:me.cards.length>=8?'pan-x':'none',
        '--tilt':((ci-((me.cards||[]).length-1)/2)*3.5)+'deg',marginLeft:ci>0?'-10px':0,zIndex:ci""","""        ...pose,touchAction:'none'""")
    sub("touchAction:t.cards.length>8?'pan-x':'none'","touchAction:'none'")
    sub("""className:'w491-own','data-long':ownCards.length>8,style:{'--n':ownCards.length},'aria-label':'Your cards'},...ownCards.map((c,i)=>{
    const angle=ownCards.length>8?0:(i-(ownCards.length-1)/2)*Math.min(6,32/ownCards.length);
    return h('div',{key:c.id,className:'pt495-inhand',style:{'--angle':angle+'deg','--rise':(angle*angle*.05)+'px','--order':i}},""",
       """className:'w491-own pt512-hand','data-rows':Math.max(1,Math.ceil(ownCards.length/10)),'aria-label':'Your cards'},...durakTray512(ownCards,(c,i,pose)=>{
    return h('div',{key:c.id,className:'pt495-inhand',style:{...pose,'--order':i}},""")
    sub('className: "durak-opponent-fan flex', 'style:{"--opp":Math.max(1,(p.cards||[]).length-1)},\n      className: "durak-opponent-fan flex',2)
    s=logo.transform(god.transform(s))
    return s

if __name__=='__main__':
    f=Path(sys.argv[1])
    f.write_text(apply(f.read_text()))
