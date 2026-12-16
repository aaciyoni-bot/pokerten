import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
from pathlib import Path
def read(n):return (Path(__file__).parent/n).read_text()
def patch(raw,native=False):
    s=raw.decode()
    require('const wPrizes=[500,1000,2500,5000,25000,100000];' in s,'Check active spin amounts')
    s=replace(s,'</head>','<style id="world19">'+read('wheel.css')+'</style></head>')
    start=s.index('function WBonus(')
    end=s.index('const worldDisclosure',start)
    b=s[start:end]
    b=b[:b.index("  spin&&h('div',{className:'wb-wheel'")]+b[b.index("  kind==='daily'&&stage"): ]
    b=replace(b,"spin?[85,91]:","")
    b=replace(b,"spin=kind==='spin',","")
    b=replace(b,"spin:500,","")
    b=replace(b,"||spin&&!wPrizes.includes(n)","")
    for t in ["(spin?3890:2590)","spin?(preview?'TRY SPIN':'SPIN'):","spin?'Spinning…':","spin?85:"]:
        b=replace(b,t,"2590" if '3890' in t else '')
    b=replace(b,'function WBonus({kind,preview,claim,close}){',"""function WBonus(props){
 return wH(props.kind==='spin'?WorldDailyWheel:WorldBoxBonus,props)
}
function WorldBoxBonus({kind,preview,claim,close}){""")
    return (s[:start]+read('wheel.js')+'\n'+b+s[end:]).encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('../lobby/live.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('../lobby/web').read_bytes()))
