from pathlib import Path
HERE=Path(__file__).resolve().parent
def patch(s):
    a=s.index('function WorldCardRoom491(')
    b=s.index('\nfunction WorldPlay(',a)
    # 496 inserts the lobby return card here. Replace only the card room.
    resume=s.find('\nfunction SeatReturnCard(',a,b)
    if resume>=0:b=resume
    assert s[a:b].count('function WorldCardRoom491(')==1
    s=s[:a]+(HERE/'cards.js').read_text().strip()+'\n'+s[b:]
    start=s.index('<style id="world-games491">')
    end=s.index('</style>',start)+len('</style>')
    s=s[:start]+'<style id="world-games491">'+(HERE/'cards.css').read_text()+'</style>'+s[end:]
    def change(before, after):
        nonlocal s
        assert s.count(before)==1,(before,s.count(before))
        s=s.replace(before,after)
    def region(start,stop,replacement):
        nonlocal s
        a=s.index(start)
        b=s.index(stop,a)
        s=s[:a]+replacement+s[b:]
    change('h(WorldCardRoom491,{t,send,seatId:state.seat.id,now,busy,notice})',
           'h(WorldCardRoom491,{t,send,seatId:state.seat.id,now,busy,notice,uid,canInspect:wallet.worldFeatures?.cardPeek===1})')
    change('features.cards===1?{cardVersion:1}', 'features.cards===1?{cardVersion:features.ofcVariants===2?2:1}')
    change("t.game==='OFC'?'Chinese · '+fmt(t.point)","t.game==='OFC'?(t.variant==='classic'?'Classic':'Joker')+' · '+fmt(t.point)")
    change("t.game.slice(-1)),","t.game==='OFC'?'OFC':t.game==='DURAK'?'D':t.game.slice(-1)),")
    change("const game = ofc ? 'Chinese poker' : 'Durak';", """const game = ofc ? 'Chinese poker' : 'Durak';
  const [variants,setVariants]=React.useState(false);
  React.useEffect(()=>{
    let active=true;
    if(ofc)window.fb.fx('pkCardTableCreate',{clubId,type:'ofcVariants',op:'ofcVariants'})
      .then(r=>{if(active)setVariants(r?.ofcVariants===2)}).catch(()=>{});
    return ()=>{active=false};
  },[ofc,clubId]);""")
    change("...(ofc ? {stake} :", "...(ofc ? {stake,...(variants?{variant:draft.variant==='classic'?'classic':'joker',jokers:draft.variant!=='classic'}:{})} :")
    change("const validRules = ofc || (", "const validRules = ofc ? (draft.variant!=='classic'||variants) : (")
    change("{stake:opts.stake ?? 5}", "{stake:opts.stake ?? 5,variant:opts.variant==='classic'?'classic':'joker'}")
    change("!ofc && field('Rules',choose(", """ofc && variants && field('Deck',choose('variant',[['joker','Joker · 54 cards'],['classic','Classic · 52 cards']])),
        ofc && !variants && draft.variant==='classic' && h('span',{role:'status'},'Classic is unavailable on this server.'),
        !ofc && field('Rules',choose(""")
    change("table: t, user, title: 'Pineapple OFC',","table: t, user, title: t.settings?.variant==='classic'?'OFC · Classic':'OFC · Joker',")
    change("'Pineapple OFC · ', pointValue", "setts.variant==='classic'?'Classic · ':'Joker · ', pointValue")
    change('    if(godView)Object.assign(t,{players:peek.data.players,deck:peek.data.deck,pairs:peek.data.pairs});',"""    if(t.type==='ofc'){
      const own=privateState?.uid===user.uid&&privateState.tableId===tableDocId&&privateState.data.handN===t.handN&&privateState.data.seq===t.seq;
      t.myDiscards=own&&ownSeat&&Array.isArray(privateState.data.disc)?privateState.data.disc:[];
    }
    if(godView)Object.assign(t,{players:peek.data.players,deck:peek.data.deck,pairs:peek.data.pairs});""")
    change('"data-phase":T.status,','"data-phase":T.status,"data-ptback":back495(),')
    change("'data-phase': showBoards ? T.status : 'setup',","'data-phase': showBoards ? T.status : 'setup', 'data-ptback':back495(),")
    change('const [rainbow, setRainbow] = useState(false);','')
    change('  const pairs=T.pairs||[],undefPairs=',"""  useDeal495(T.status==='playing'?T.handN:null,(me?.cards||[]).map(c=>c.id));
  const pairs=T.pairs||[],undefPairs=""")
    region("  useEffect(() => {\n    if (T.status !== 'playing' || !ownBoard || !(me.flC > 0)) return;",'  const handleJoin = () => canSit',"""  useDeal495(T.status==='playing'?T.handN:null,(me?.pending||[]).map(c=>c.id));
  const celebration=p=>review&&qualifies495(T.lastResults?.rows?.find(r=>r.uid===p.uid),p)&&React.createElement(Rainbow495,{hand:T.id+'/'+T.handN,at:T.showdownAt,now:Date.now()});
""")
    region('rainbow && ReactDOM.createPortal(', 'drag && ReactDOM.createPortal(', '')
    region('(p.disc || []).length > 0 && React.createElement("div", {','React.createElement("div", {\n    className: "text-[8px] text-purple-300/90 font-bold text-center"', '')
    a=s.index("function OFCHandView(");s=s[:a]+s[a:].replace("  }, ch.bubbles[p.uid] && React.createElement","  }, celebration(p), ch.bubbles[p.uid] && React.createElement",1)
    region('  })(), (me.disc || []).length > 0 && React.createElement("div", {','isMyTurn && (() => {\n    const SUIT_ORD','  })(), ')
    change('    }), lbl(tE, !!tE, true, foulTM))','    }), h(PrivateDiscards495,{cards:T.myDiscards||[]}), lbl(tE, !!tE, true, foulTM))')
    change('  }, user.username), React.createElement("span", {\n    className: "text-[10px] font-black text-emerald-300"', '  }, user.username), celebration(me), React.createElement("span", {\n    className: "text-[10px] font-black text-emerald-300"')
    change('    }, "The third card was discarded"', '    }, "Unplaced card will be discarded"')
    change('      (me.disc || []).forEach(add);','      (T.myDiscards || []).forEach(add);')
    change("  const resultsOpen = !!res && (resultView === 'open' || (resultView === 'auto' && review && ownBoard));", """  const [reveal,setReveal]=useState(true);
  useEffect(()=>{if(!review)return;const id=setTimeout(()=>setReveal(false),2600);return()=>clearTimeout(id)},[review]);
  const resultsOpen = !!res && (resultView === 'open' || (resultView === 'auto' && review && ownBoard && !reveal));""")
    region("    }, wildResolved && React.createElement(\"span\", {\n      className: `ofc-wild-mark","  const renderBack = ({key,tiny})", """    },React.createElement(Card495,{c}),wildResolved&&React.createElement('span',{className:'pt495-resolved'},'★'));
  };
""")
    change("const rz = (jokerViz[p.uid] || {})[c.id];","const rz = T.lastResults?.rows?.find(r=>r.uid===p.uid)?.resolved?.[c.id] || (jokerViz[p.uid] || {})[c.id];")
    change("      flNext,\n      assign\n", "      flNext,\n      assign:[...assign]\n")
    change("      for (const c of OFC_ALL52) {\n        cur.push(c);", """      const row=slots[k][0], occupied={top,mid,bot}[row];
      for (const c of OFC_ALL52) {
        if(occupied.some(x=>x.v===c.v&&x.suit===c.suit)||cur.some((x,i)=>slots[i][0]===row&&x===c))continue;
        cur.push(c);""")
    change("        marginLeft: ci > 0 ? '-10px' : 0,", "        '--tilt':((ci-((me.cards||[]).length-1)/2)*3.5)+'deg', marginLeft: ci > 0 ? '-10px' : 0,")
    change('seenSet.set.size + seenSet.jokers, "/54) "', "seenSet.set.size + seenSet.jokers, setts.variant==='classic'?'/52) ':'/54) '")
    change('  }))), React.createElement("div", {\n    className: "flex items-center gap-1.5 justify-center pt-0.5"', """  }))), setts.variant!=='classic' && React.createElement("div", {
    className: "flex items-center gap-1.5 justify-center pt-0.5" """.rstrip())
    change('    className: "flex justify-center items-center gap-2"\n    }, React.createElement("button", {\n      onClick: () => doConfirm', '    className: "pt495-controls"\n    }, React.createElement("button", {\n      onClick: () => doConfirm')
    change('    }, "Unplaced card will be discarded"', '    }, "Discard 1"')
    import runpy
    s=runpy.run_path(str(HERE/'club-gestures.py'))['patch_club'](s)
    s=runpy.run_path(str(HERE/'club-peek.py'))['patch_peek'](s)
    s=runpy.run_path(str(HERE/'release-control.py'))['patch_controls'](s)
    return s
