import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('927baca0d3810421544fd3a2d1339250fabb63eda02d687b68702e25e188a9c8' if native else 'cf4220497a777cd2811af55d08becf07f62d6b4f8eb002ef31da68c1359ad7c2')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 sub("className:'blue-game-picker ww-tabs'", "className:'blue-game-picker ww-tabs ww-casino-nav'")
 sub(".map(([k,n,id,icon])=>h('button',{key:k,className:'game-seg'", """.map(([k,n,id,icon])=>k==='casino'?h('button',{key:k,type:'button',className:'ww-casino-open','aria-label':n,'aria-pressed':mode===k,onClick:()=>send(k)},
 h('i',{className:'fa-solid fa-dice','aria-hidden':true}),h('strong',null,'CASINO'),h('i',{className:'fa-solid fa-chevron-right','aria-hidden':true})):h('button',{key:k,className:'game-seg'""")
 sub('</head>',"""<style>
body.poker-theme #root .ww-root .ww-home .ww-tabs.ww-casino-nav{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px 7px!important;overflow:visible!important;height:auto!important;margin-bottom:15px!important}
.ww-casino-nav button.ww-casino-open{grid-column:1/-1;width:100%;min-height:54px;position:relative;isolation:isolate;display:flex;flex-direction:row;align-items:center;justify-content:center;gap:12px;direction:ltr;color:#ffdf9d;border-radius:10px;border:1px solid #efbc66;background:linear-gradient(105deg,#0d2734,#103f50,#0d2734);box-shadow:0 0 14px #ffc05438,inset 0 0 15px #f8bd481c,inset 0 1px 1px #fff3b455;touch-action:manipulation}
.ww-casino-open strong{font-size:clamp(19px,5vw,23px);letter-spacing:2.5px;font-weight:900;line-height:1.15;text-shadow:0 1px 2px #041827,0 0 13px #ffbb5066}
.ww-casino-open i.fa-dice{font-size:24px;color:#ffdb8c;filter:drop-shadow(0 0 5px #ffb33270)}
.ww-casino-open i.fa-chevron-right{font-size:15px;color:#ffdf9d}
.ww-casino-open:before{content:'';position:absolute;inset:-1px 12% auto;height:2px;background:linear-gradient(90deg,transparent,#fff1b9,transparent);filter:drop-shadow(0 0 4px #ffbe50);pointer-events:none}
.ww-casino-nav button.ww-casino-open[aria-pressed=true]{color:#fff2c8;background:linear-gradient(105deg,#113545,#146079,#113545);border-color:#ffe6a0;box-shadow:0 0 16px #ffc05455,inset 0 0 18px #ffd46730}
.ww-casino-open:focus-visible{outline:2px solid #fff1be;outline-offset:3px}
.ww-casino-open:active{filter:brightness(1.2)}
</style></head>""")
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
