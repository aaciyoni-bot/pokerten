import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('4dfddcdbb8ef5a4110579b4c8aefeea586e9b80be6f2de8f4f9b95b4b95a01a3' if native else 'f7de835f62d1c9f7404aa50582198c4071bc2f740c66e53469b2dda95de3df72')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 a=s.index('  if(scroll&&rail&&i!==ix')
 b=s.index('  if(scroll&&rail)rail.scrollLeft',a)
 sub(s[a:b],'')
 a=s.index("   navArrow(true,ix===")
 b=s.index("   h('div',{className:'wx-step'}",a)
 sub(s[a:b],"   hints(ix,collection.length)),\n")
 sub("className:'wx-frame'", "className:'wx-frame',onClickCapture:edge(ix,collection.length,shiftGame)")
 a=s.index(' function navArrow(')
 b=s.index(' function activity()',a)
 sub(s[a:b],""" function edge(index,count,move){
  return e=>{
   if(!e.detail)return;
   const r=e.currentTarget.getBoundingClientRect(),x=e.clientX-r.left;
   const dir=x<40?-1:x>r.width-40?1:0;
   if(!dir)return;
   e.preventDefault();e.stopPropagation();
   if(index+dir>=0&&index+dir<count)move(index+dir)
  }
 }
 function hints(index,count){
  return [-1,1].map(d=>index+d<0||index+d>=count?null:
   h('span',{key:d,className:'wx-hint '+(d<0?'wx-prev':'wx-next'),'aria-hidden':true},
    h('svg',{viewBox:'0 0 24 36',width:22,height:34,fill:'none',stroke:'currentColor',strokeWidth:2.4,strokeLinecap:'round',strokeLinejoin:'round'},
     h('path',{d:'M3 7L11 18L3 29',opacity:.45}),h('path',{d:'M11 7L19 18L11 29'}))))
 }
""")
 a=s.index("   h('div',{className:'wr-tools'},navArrow")
 b=s.index("   h('div',{className:'wr-rail'",a)
 sub(s[a:b],"""   h('div',{className:'wr-tools'},h('span',null,'BLINDS  ·  '+(current+1)+' / '+levels.length)),
   h('div',{className:'wr-frame',onClickCapture:edge(current,levels.length,stepTo)},
""")
 sub("   h('div',{className:'wr-control'},","   hints(current,levels.length)),\n   h('div',{className:'wr-control'},")
 a=s.index('.wx-frame .wx-arrow{position:absolute')
 a=s.rindex('.wx-frame .wx-arrow,',0,a)
 b=s.index('.wr-tools,.wx-step{direction:ltr}',a)
 sub(s[a:b],""".wr-frame{position:relative;direction:ltr}
.wr-stakes .wr-tools{justify-content:center;min-height:32px}
.wx-frame .wx-reel{padding-inline:max(8%,25px);scroll-padding-inline:max(8%,25px)}
@media(min-width:700px){.wx-frame .wx-reel{padding-inline:16%;scroll-padding-inline:16%}}
.wx-hint{position:absolute;inset-block:0;width:26px;z-index:2;pointer-events:none;display:grid;place-items:center;color:#9cdfff;user-select:none;opacity:.86}
.wx-hint svg{pointer-events:none;filter:drop-shadow(0 1px 3px #00101f)}
.wx-hint.wx-next{right:0}.wx-hint.wx-prev{left:0;transform:scaleX(-1)}
""")
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
