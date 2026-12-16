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
    start=s.index('<style id="world16">')
    end=s.index('</style>',start)
    s=s[:start]+'<style id="world17">'+read('bonus.css')+s[end:]
    start=s.index('const bonusImage=n=>')
    end=s.index('function WorldRewards477(',start)
    return (s[:start]+read('bonus.js')+'\n'+s[end:]).encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('prev.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('before').read_bytes()))
