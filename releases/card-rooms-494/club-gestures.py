"""Upgrade only the club OFC hand editor in the existing 495 client."""
def patch_club(s):
    start = s.index('function OFCHandView(')
    end = s.index('const TOUR_SIZE', start)
    view = s[start:end]

    def change(old, new):
        nonlocal view
        assert view.count(old) == 1, (old, view.count(old))
        view = view.replace(old, new)

    def region(a, b, new):
        nonlocal view
        i = view.index(a)
        j = view.index(b, i)
        view = view[:i] + new + view[j:]

    region('  const placeInRow = (cardId, row) => {', '  useDeal495(', r"""  // Stage is the existing server contract: pending card ID -> row. Entries
  // retain their position within each row, including when two cards trade places.
  const inDeal = id => isMyTurn && !!id && me?.pending?.some(c => !c.hidden && c.id === id);
  const edit = (cardId, target) => {
    if (!target || !inDeal(cardId)) return;
    const entries = Object.entries(stage);
    const from = stage[cardId];
    const {row, swap, hand} = target;
    let next;
    if (swap) {
      if (cardId === swap || !inDeal(swap) || !stage[swap]) return;
      next = entries.map(([id,r]) => [id === swap ? cardId : id === cardId ? swap : id, r]);
    } else if (hand) {
      if (!from) return;
      next = entries.filter(([id]) => id !== cardId);
    } else {
      if (!['top','mid','bot'].includes(row) || row === from) return;
      if ((me[row] || []).length + entries.filter(([,r]) => r === row).length >= rowSize(row)) {
        flashErr("The row is full");
        return;
      }
      if (!from && entries.length >= needPlace) {
        flashErr("Swap with a card on your board");
        return;
      }
      next = entries.filter(([id]) => id !== cardId);
      next.push([cardId,row]);
    }
    setStage(Object.fromEntries(next));
    setSelCard(null);
    setErrMsg('');
    playSnd(hand ? 'fold' : 'tile');
  };
  const targetAt = (e, src) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || !src.board?.contains(el)) return null;
    const swap = el.closest('[data-ofc-stage]')?.dataset.ofcStage;
    if (swap) return swap !== src.card.id && inDeal(swap) ? {swap} : null;
    if (el.closest('[data-ofc-tray]')) return stage[src.card.id] ? {hand:true} : null;
    const row = el.closest('[data-ofc-row]')?.dataset.ofcRow;
    // Never treat an earlier street's face or the private discard history as an empty slot.
    if (!row || el.closest('[data-ofc-rank]') || row === stage[src.card.id]) return null;
    if (!stage[src.card.id] && stagedCount >= needPlace) return null;
    const count = (me[row] || []).length + Object.values(stage).filter(r => r === row).length;
    return count < rowSize(row) ? {row} : null;
  };
  const startPointer = (e, card) => {
    if (pointer.current || !inDeal(card.id) || !e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    const el = e.currentTarget;
    try { el.setPointerCapture(e.pointerId); } catch { return; }
    pointer.current = {pointerId:e.pointerId, card, board:el.closest('.ofc-own-board'), x:e.clientX, y:e.clientY, moved:false};
  };
  const moved = (e, src) => src.moved || Math.hypot(e.clientX-src.x,e.clientY-src.y) >= 6;
  const movePointer = e => {
    const src = pointer.current;
    if (!src || src.pointerId !== e.pointerId || !moved(e,src)) return;
    src.moved = true;
    setDrag({id:src.card.id, card:src.card, x:e.clientX, y:e.clientY, target:targetAt(e,src)});
  };
  const endPointer = e => {
    const src = pointer.current;
    if (!src || src.pointerId !== e.pointerId) return;
    pointer.current = null;
    if (!moved(e,src) && e.type === 'pointerup') {
      if (inDeal(src.card.id)) ptCardRelease498(e,suppressClick);
      return;
    }
    suppressClick.current = true;
    setDrag(null);
    if (e.type === 'pointerup') edit(src.card.id, targetAt(e,src));
  };
  const gesture = card => ({
    onPointerDown:e => startPointer(e,card),
    onPointerMove:movePointer, onPointerUp:endPointer,
    onPointerCancel:endPointer, onLostPointerCapture:endPointer,
    onContextMenu:e => e.preventDefault(),
    style:{touchAction:'none',opacity:drag?.id === card.id ? .3 : 1}
  });
  const afterDrag = e => {
    if (!suppressClick.current || e.detail === 0) return false;
    suppressClick.current = false;
    return true;
  };
  useEffect(() => {
    const cancel = () => {
      if (!pointer.current) return;
      pointer.current = null;
      suppressClick.current = true;
      setDrag(null);
    };
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, []);
""")
    change('    key, c,\n    sel,', '    key, c, actions,\n    sel,')
    change("key, onClick, 'data-ofc-rank':", "key, onClick, ...actions, 'data-ofc-rank':")
    change("${mine && drag ? 'ring-2 ring-teal-400/70 bg-teal-500/10' : ''}", "${mine && drag?.target?.row === row ? 'pt495-drop' : ''}")
    change("onClick: mine && isMyTurn && selCard ? () => placeInRow(selCard,row) : undefined,",
           "onClick: mine && isMyTurn && selCard ? e => { if (!e.target.closest('[data-ofc-rank]')) edit(selCard,{row}); } : undefined,")
    change('e.preventDefault(); placeInRow(selCard,row);', 'e.preventDefault(); edit(selCard,{row});')
    region('    }), stagedHere.map(c => renderCard({', ' Array(Math.max(0, size - placedRow.length', r"""    }), stagedHere.map(c => {
      const activate = e => {
        e.stopPropagation();
        if (afterDrag(e)) return;
        if (selCard && selCard !== c.id) edit(selCard,{swap:c.id});
        else edit(c.id,{hand:true});
      };
      return renderCard({
        key:c.id, c, onClick:activate,
        actions:{
          ...gesture(c),
          'data-ofc-stage':c.id,
          'data-swap-target':drag?.target?.swap === c.id,
          role:'button',tabIndex:0,
          'aria-label':(selCard ? 'Swap with ' : 'Return to hand: ') + (c.v === 0 ? 'joker' : ofcName(c.v)+' '+c.suit),
          onKeyDown:e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e); }
          }
        }
      });
    }),""")
    change("  }, errMsg), drag && ReactDOM.createPortal(React.createElement(\"div\", {",
           """  }, errMsg), drag && ReactDOM.createPortal(React.createElement("div", {
    className:'pt495-club-ghost', 'aria-hidden':true,""")
    change("transform: 'translate(-50%, -60%) scale(1.15)'", "transform: 'translate(-50%, -76%) scale(1.1)'")
    change("    c: drag.card,\n    sel: true", "    c: drag.card")
    # Don't recompute hand grades and joker assignments for each pointermove.
    # Warnings and swap guidance share the sort strip's reserved height.
    grades = view[view.index('    const merged = row =>'):view.index('    const lbl = (ev,')]
    change(grades, '')
    change('  const res = betweenHands ? T.lastResults : null;', """  const {tE,mE,bE,foulTM,foulMB} = useMemo(() => {
    if (!showBoards || !ownBoard) return {};
""" + grades + """    return {tE,mE,bE,foulTM,foulMB};
  }, [showBoards,ownBoard,me,stage]);
  const res = betweenHands ? T.lastResults : null;""")
    region('lbl(bE, !!bE, false, foulMB)), (foulTM || foulMB)', '  })(), isMyTurn &&', 'lbl(bE, !!bE, false, foulMB)));\n')
    change('"Your turn: pick a card ← tap a row · place "', '"Drag or tap · Place "')
    change('handCards.length > 1 && React.createElement("div", {', 'React.createElement("div", {')
    change('className: "flex justify-center items-center gap-1.5 mb-1.5"\n    }, React.createElement("span", {',
           """className: "pt495-sort flex justify-center items-center gap-1.5 mb-1.5"
    }, foulTM || foulMB ? h('strong',{role:'alert',className:'text-rose-300'},'Foul · Check your rows') :
       handCards.length < 2 ? h('span',null,'Drag onto a card to swap') : h(React.Fragment,null,React.createElement("span", {""")
    change('"🎨 By color")), React.createElement("div", {', '"🎨 By color"))), React.createElement("div", {')
    change('className: "flex justify-center gap-1.5 flex-wrap mb-2",',
           """'data-ofc-tray':true, 'data-many':(me.pending || []).length > 5, 'data-return-target':drag?.target?.hand || false,
      className: "flex justify-center items-center gap-1.5 flex-wrap mb-2",""")
    region("      onPointerDown: e => startPointer(e, c),", "    }, renderCard({", """      ...gesture(c),
      onClick: e => {
        if (!afterDrag(e)) setSelCard(current => current === c.id ? null : c.id);
      }
""")
    change('className: "text-slate-600 text-[10px] font-bold py-3"\n    }, "All cards placed"', 'className: "text-sky-200 text-[11px] font-bold py-3"\n    }, "Drag here to return a card"')
    change('disabled: stagedCount !== needPlace,', 'disabled: !!drag || stagedCount !== needPlace || Object.keys(stage).some(id => !inDeal(id)),')
    change('stagedCount > 0 && React.createElement("button", {', 'React.createElement("button", {\n      disabled: !stagedCount || !!drag,')
    change("        setStage({});\n        setSelCard(null);", "        setStage({});\n        setSelCard(null);\n        setErrMsg('');")
    s = s[:start] + view + s[end:]
    css = r"""
/* Keep target and painted card bounds identical for every tentative card. */
#root .ofc-own-board [data-ofc-stage],#root .ofc-own-board [data-ofc-tray] button {
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab
}
#root .ofc-own-board [data-ofc-stage] {
  transform:none!important;translate:none!important;transition:none;outline:1px solid #fbd16f;outline-offset:0
}
#root .ofc-own-board [data-ofc-stage]:focus-visible,
#root .ofc-own-board .pt495-drop,
#root .ofc-own-board [data-return-target=true] {
  outline:2px solid #52fff2;outline-offset:0;box-shadow:0 0 10px #2bedffad;border-radius:6px
}
#root .ofc-own-board [data-swap-target=true] {
  outline:2px solid #ffb130;box-shadow:0 0 11px 3px #ffae26!important;z-index:2
}
.pt495-club-ghost,.pt495-club-ghost *{pointer-events:none!important}
.pt495-club-ghost .ofc-card {
  width:min(14vw,7dvh,66px)!important;height:min(19.6vw,9.8dvh,92px)!important;
  border-radius:6px;box-shadow:0 6px 13px #00142fb0,0 0 6px #54eaff!important
}
#root .ofc-room .ofc-own-board [data-ofc-tray] {
  min-height:min(19.6vw,9.8dvh,92px);margin-bottom:8px;position:relative
}
#root .ofc-own-board .pt495-sort {height:24px;font-size:11px;font-weight:700;color:#9bd8f9}
#root .ofc-own-board .pt495-controls button{touch-action:manipulation}
@media(max-width:350px) {
  #root .ofc-room .ofc-own-board .pt495-controls button {padding-inline:6px;font-size:11px}
}
@media(max-height:620px) and (orientation:portrait) {
  #root .ofc-room[data-phase=playing] .ofc-opponent [data-public-row]>* {width:2.8dvh!important;height:3.92dvh!important}
  #root .ofc-room[data-phase=playing] .ofc-own-board .ofc-hero-board {--slot:4.83dvh;gap:3px;padding-block:1px;margin-block:2px}
  #root .ofc-own-board .pt495-sort {margin-bottom:3px}
}
@media(max-height:690px) and (orientation:portrait) {
  #root .ofc-room .ofc-hero-board .pt495-disc {grid-template-columns:minmax(0,1fr);padding:2px;gap:1px}
  #root .ofc-room .ofc-hero-board .pt495-disc>span {font-size:min(17cqw,7px)}
}
#root .ofc-own-board .pt495-controls button:disabled {
  color:#b5c9df!important;background:#112848!important;border:1px solid #33577e!important;
  animation:none;text-shadow:none;box-shadow:none!important
}
@media(max-width:480px){
  #root .ofc-room .ofc-own-board [data-ofc-tray]{min-height:19.32vw;margin-bottom:5px}
}
@media(max-height:790px) and (orientation:portrait){
  #root .ofc-room .ofc-own-board [data-ofc-tray]{min-height:8.26dvh;margin-bottom:4px}
}
#root .ofc-room .ofc-own-board [data-ofc-tray][data-many=true] {
  --deal:min(8.65vw,4.15dvh,48px);min-height:calc(2.8 * var(--deal) + 4px);
  max-width:calc(9 * var(--deal) + 32px);margin-inline:auto;align-content:center;gap:4px
}
#root .ofc-room .ofc-own-board [data-ofc-tray][data-many=true] button[aria-pressed]>.ofc-card {
  width:var(--deal)!important;height:calc(1.4 * var(--deal))!important
}
#root .ofc-room .ofc-own-board .pt495-controls button:first-child:enabled {
  animation:none;background:linear-gradient(#fff1ae,#f6c053 48%,#dc8a13 51%,#ffcf6b)!important;
  color:#251303!important;border:1px solid #fff1ad!important;box-shadow:0 0 9px #ffb83277!important;
  text-shadow:none
}
"""
    stop = s.index('</style>', s.index('<style id="world-games491">'))
    return s[:stop] + css + s[stop:]
