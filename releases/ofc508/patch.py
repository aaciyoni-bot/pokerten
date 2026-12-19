"""A scalable, centered lobby card for the three-letter OFC mark."""
from pathlib import Path
import sys

# Only the OFC lobby thumbnail uses this asset. It is decorative, and the
# table's accessible name, stakes, occupancy and hit target are unchanged.
icon = """h('svg',{viewBox:'0 0 48 62',width:'100%',height:'100%',className:'ofc-mark508',focusable:'false','aria-hidden':true},
      h('path',{fill:'#0576b1',d:'M24 4l6 7-6 7-6-7zM24 44l6 7-6 7-6-7z'}),
      h('g',{fill:'none',stroke:'#102035',strokeWidth:4,strokeLinejoin:'round',strokeLinecap:'square'},
       h('rect',{x:5,y:23,width:9,height:16,rx:4.5}),
       h('path',{d:'M20 39V23h9M20 30h7M42 25C40 21 34 22 34 27V35C34 40 40 41 42 37'})))"""
css = """<style id="ofc-mark508">
.w13 .x-list .x-row[data-kind="OFC"] .x-cards{
 width:7.6cqw;height:9.9cqw;box-sizing:border-box;
 background:linear-gradient(145deg,#fff,#e3f1fb);border-color:#e1f3ff;
 grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);
}
.w13 .x-list .x-cards .ofc-mark508{display:block;pointer-events:none;min-width:0;min-height:0}
</style>
"""
p = Path(sys.argv[1])
before = p.read_bytes().decode()
old = "t.game==='OFC'?'OFC':t.game==='DURAK'?'D':t.game.slice(-1)"
new = old.replace("?'OFC':","?"+icon+":")
assert before.count(old) == before.count('</head>') == 1
assert 'ofc-mark508' not in before and new not in before
after = before.replace(old,new).replace('</head>',css+'</head>')
assert after.replace(new,old).replace(css,'') == before
p.write_bytes(after.encode())
