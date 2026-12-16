import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
from pathlib import Path
def read(n):return (Path(__file__).parent/n).read_text()
for key in [84,85,86,88,91,92]:
    art['assets/world-bonus-'+str(key)+'.webp']=base64.b64decode(read(str(key)+'.b64').strip(),validate=True)
def patch(raw,native=False):
    s=raw.decode()
    s=replace(s,'</head>','<style id="world15">'+read('bonus.css')+'</style></head>')
    start=s.index('function WFoil(')
    end=s.index('function WorldRewards477(',start)
    s=s[:start]+read('bonus.js')+'\n'+s[end:]
    return s.encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('prev.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('before').read_bytes()))
