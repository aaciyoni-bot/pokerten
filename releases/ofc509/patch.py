from pathlib import Path
import sys
p=Path(sys.argv[1])
base=s=p.read_bytes().decode()
edits=[]

def sub(before,after):
    global s
    assert s.count(before)==1 and before!=after, before[:65]
    edits.append((before,after))
    s=s.replace(before,after,1)

styles="""<style id="pt509-observer">
#root .pt509-next{
 display:flex;align-items:center;justify-content:center;flex-flow:row wrap;gap:5px 8px;
 margin:5px auto 1px;padding:5px 6px;border:1px solid #5aa8dc80;border-radius:10px;
 background:linear-gradient(120deg,#0c2c4ee6,#08192ef5);box-shadow:inset 0 1px 5px #55bcff24;
 width:100%;min-width:0;max-width:100%;font-variant-numeric:tabular-nums;line-height:1;
}
#root .pt509-key{color:#99e0ff;font-size:10px;font-weight:850;letter-spacing:.07em;display:flex;align-items:baseline;gap:5px}
#root .pt509-key b{font-size:11px;color:#ffda87;letter-spacing:0}
#root .pt509-cards{display:flex;flex-wrap:wrap;max-width:100%;align-items:center;justify-content:center;gap:3px}
#root .pt509-face{
 font:900 15px/.98 Arial,sans-serif;min-width:24px;height:35px;padding:2px;
 display:inline-flex;align-items:center;justify-content:center;flex-direction:column;
 color:#111c2b;background:linear-gradient(145deg,#ffffff,#f7f0dd);border-radius:4px;
 border:1px solid #fff7df;box-shadow:0 2px #bdb39e,0 3px 4px #030b198c;margin-bottom:2px;
}
#root .pt509-face small{font:normal 15px/.94 Arial,sans-serif;color:inherit}
#root .pt509-face[data-suit="♦"]{color:#1455a3}
#root .pt509-face[data-suit="♥"]{color:#b21c32}
#root .pt509-face[data-suit="♣"]{color:#00683b}
#root .pt509-face[data-suit="🃏"]{color:#6243ae}
#root .ofc-room[data-god-view=true] .ofc-playfield:has(.pt509-next){overflow-y:auto;justify-content:flex-start;overscroll-behavior:contain}
#root .ofc-room .ofc-opponents:has(.pt509-next){flex:none;align-items:start}
#root .ofc-room .ofc-opponent:has(.pt509-next){min-width:0;max-height:none;height:auto;overflow:visible}
@media (max-width:540px){
 #root .ofc-room .pt509-next{padding:4px 1px;gap:4px;flex-direction:column}
 #root .ofc-room .pt509-face{font-size:13px;min-width:20px;height:30px}
 #root .ofc-room .pt509-face small{font-size:13px}
}
</style>
"""
sub('</head>',styles+'</head>')
anchor="function WorldGallery501({uid,family,variant,header=false}){"
sub(anchor,"""// Render only the viewer's version-bound response. No stock, requests or client predictions.
function OfcNext509({items,seat}){
 const h=React.createElement;
 if(!Array.isArray(items)||!Number.isInteger(seat))return null;
 const packet=items.find(p=>p?.seat===seat);
 if(!packet||!Number.isInteger(packet.round)||packet.round<1||packet.round>5||
    !Array.isArray(packet.cards)||![3,5,14,15,16,17].includes(packet.cards.length)||
    packet.cards.some(c=>!(c?.r===0&&c.s==='🃏')&&!(Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s))))return null;
 return h('div',{className:'pt509-next',role:'group',dir:'ltr','data-pt509-seat':seat,
    'aria-label':'Seat '+(seat+1)+' · Next deal · Round '+packet.round},
  h('span',{className:'pt509-key'},'NEXT',h('b',null,'R'+packet.round)),
  h('span',{className:'pt509-cards'},packet.cards.map((c,i)=>{
    const rank=({0:'★',11:'J',12:'Q',13:'K',14:'A'})[c.r]||String(c.r);
    return h('span',{key:i,className:'pt509-face','data-suit':c.s,'aria-label':c.r?rank+c.s:'Joker'},
      rank,h('small',null,c.r?c.s:'J'));
  })));
}
"""+anchor)
sub("worldGalleryReady501(uid).then(ok=>{if(!stale&&allowed())support(ok)});",
    "worldGalleryReady501(uid).then(ok=>{if(!stale&&allowed())support(ok||(family==='ofc'&&privileged))});")
sub("p.revealed?'Showdown':'Hand'));","""p.revealed?'Showdown':'Hand'),
    ofc&&privileged&&allowed()&&t.observing===true&&t.privileged===true&&t.phase==='card'&&!p.waiting&&
      h(OfcNext509,{items:t.ofcNext,seat:p.index}));""")
sub("strip('Stock · '+view.deck.length,view.deck,'stock')","t.game==='DURAK'&&strip('Stock · '+view.deck.length,view.deck,'stock')")
sub("deck:peek.data.deck,pairs:peek.data.pairs","deck:t.type==='ofc'?[]:peek.data.deck,pairs:peek.data.pairs")
sub("  return{table,godView,error,busy,run,timeLeft:Math.max(0,timeLeft)};",
"""  const ofcNext=godView && !document.hidden && publicState.type==='ofc' && publicState.status==='playing' &&
    !publicState.players?.[user.uid] && Array.isArray(peek.data.ofcNext) ? peek.data.ofcNext : null;
  return{table,godView,error,busy,run,ofcNext,timeLeft:Math.max(0,timeLeft)};""")
a=s.index('  const godFutureOfc = useMemo(')
b=s.index('  const stagedCount = Object.keys(stage).length;',a)
sub(s[a:b],"""  const upcoming=godView && isGod && !me && !document.hidden && T.status==='playing' ? game.ofcNext : null;
""")
a=s.index('godView && isGod && godFutureOfc.length > 0')
b=s.index('showBoards && ownBoard && React.createElement("div", {',a)
sub(s[a:b-2], 'null')
sub('  }, (p.pending || []).length > 0 && React.createElement("div", {',
"""  }, upcoming && !p.left && h(OfcNext509,{items:upcoming,seat:p.seatIndex}),
  (p.pending || []).length > 0 && React.createElement("div", {""")
# Clear private observer data on revocation, account switch and app background.
sub("  const peekGeneration=window.fb?.viewerGrant?.generation;",
"""  const peekGeneration=window.fb?.viewerGrant?.generation;
  const [viewerEpoch509,bumpViewer509]=useState(0);
  useEffect(()=>{
    if(!wantPeek)return;
    const reset=()=>{setPeek(null);bumpViewer509(n=>n+1)};
    window.addEventListener('pokerten-access-changed',reset);
    document.addEventListener('visibilitychange',reset);
    const until=window.fb?.viewerGrant?.expiresAt;
    const timer=Number.isFinite(until)&&until>Date.now()?setTimeout(reset,until-Date.now()+1):null;
    return()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',reset);document.removeEventListener('visibilitychange',reset)};
  },[wantPeek,peekGeneration,user.uid,tableDocId,viewerEpoch509]);""")
sub("    if(!peekEmail || publicState?.id!==tableDocId)return;", "    if(document.hidden || !peekEmail || publicState?.id!==tableDocId)return;")
sub("if(!stopped && data?.seq===seq","if(!stopped && !document.hidden && data?.seq===seq")
sub("},[peekEmail,peekGeneration,publicState?.id,publicState?.seq,publicState?.handN,tableDocId,user.uid]);",
    "},[viewerEpoch509,peekEmail,peekGeneration,publicState?.id,publicState?.seq,publicState?.handN,tableDocId,user.uid]);")
sub("const godView=!!(peekEmail && publicState?.id===tableDocId && peek?.tableId===tableDocId &&",
    "const godView=!!(!document.hidden && peekEmail && publicState?.id===tableDocId && peek?.tableId===tableDocId &&")
assert "godFutureOfc" not in s and "Your upcoming cards" not in s
restored=s
for old,new in reversed(edits):
    if new=='null':restored=restored.replace('null, showBoards && ownBoard',old+', showBoards && ownBoard',1)
    else:
        assert restored.count(new)==1,new[:40]
        restored=restored.replace(new,old,1)
assert restored==base
p.write_bytes(s.encode())
