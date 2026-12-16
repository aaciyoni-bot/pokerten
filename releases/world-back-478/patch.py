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
    s=replace(s,"const handlePopState = event => {","const handlePopState = event => {\n      if(window.ptWorldCasinoHistory)return window.ptWorldCasinoHistory(event);")
    s=replace(s,"src:'casino/world13.html?game=","src:'casino/world14.html?game=")
    s=replace(s,"back:()=>{report('');chooseGame('')}","back:leaveFloor")
    s=replace(s," const frame=React.useRef(null);\n React.useLayoutEffect(()=>{\n  if(!atFloor", " const frame=React.useRef(null);\n"+read('back.js')+" React.useLayoutEffect(()=>{\n  if(!atFloor")
    require(s.count('onClick:()=>send(k)')==2,'Unexpected world navigation')
    return s.replace('onClick:()=>send(k)','onClick:()=>openTab(k)').encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('prev.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('before').read_bytes()))
