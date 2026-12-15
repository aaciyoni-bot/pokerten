import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('4a4633b4f635494cade3ea68cc9ad7eeab243b081424464f6b781d384b1bb91b' if native else '975b615e5406e5f391446fb26e357d0fc9b6a8b537bb551ac697485f7a121f4e')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 sub('const i=(index+collection.length)%collection.length;', 'if(index<0||index>=collection.length)return;const i=index;')
 sub("   h('div',{ref:gameRail,", "   h('div',{className:'wx-frame'},h('div',{ref:gameRail,")
 a=s.index("   h('div',{className:'wx-step'},")
 b=s.index('\n }',a)
 sub(s[a:b],"""   navArrow(true,ix===0,'Previous game',()=>shiftGame(ix-1)),
   navArrow(false,ix===collection.length-1,'Next game',()=>shiftGame(ix+1))),
   h('div',{className:'wx-step'},collection.map(([id,title,short],i)=>h('button',{key:id,'aria-label':'Select '+title,'aria-pressed':ix===i,onClick:()=>shiftGame(i)},short))))
 }
 function navArrow(left,disabled,name,action){
  return h('button',{className:'wx-arrow '+(left?'wx-prev':'wx-next'),type:'button',disabled,'aria-label':name,onClick:action},
   h('svg',{'aria-hidden':true,viewBox:'0 0 24 24',width:30,height:30},h('path',{d:left?'M15 5L8 12L15 19':'M9 5L16 12L9 19',fill:'none',stroke:'currentColor',strokeWidth:2.8,strokeLinecap:'round',strokeLinejoin:'round'})))""")
 sub("h('button',{'aria-label':'Previous blinds',disabled:current<=0,onClick:()=>stepTo(current-1)},'‹')","navArrow(true,current<=0,'Previous blinds',()=>stepTo(current-1))")
 sub("h('button',{'aria-label':'Next blinds',disabled:current>=levels.length-1,onClick:()=>stepTo(current+1)},'›')","navArrow(false,current>=levels.length-1,'Next blinds',()=>stepTo(current+1))")
 sub('.wx-step button:is(:first-child,:last-child){flex:0 0 7%;font:24px/1 Arial;color:#93d7ff}', '')
 sub('</head>',"""<style>
.wx-frame{position:relative;direction:ltr}
.wx-frame .wx-arrow,.wr-tools .wx-arrow{display:grid;place-items:center;background:transparent;border:0;padding:0;color:#bdeaff;width:44px;height:44px;touch-action:manipulation}
.wx-frame .wx-arrow{position:absolute;top:50%;transform:translateY(-50%);z-index:2}
.wx-frame .wx-prev{left:-6px}.wx-frame .wx-next{right:-6px}
.wx-arrow svg{background:linear-gradient(#204766,#0a2236);box-shadow:0 2px 6px #0009,inset 0 0 0 1px #80cfffaa;border-radius:50%;padding:5px;width:32px;height:32px;box-sizing:border-box}
.wx-arrow:active svg{transform:scale(.92)}
.wx-arrow:disabled{visibility:hidden;pointer-events:none}
.wr-tools,.wx-step{direction:ltr}
</style></head>""")
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
