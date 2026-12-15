import hashlib,tarfile,sys,io,base64
from pathlib import Path
root=Path(__file__).parent
digest=lambda b:hashlib.sha256(b).hexdigest()
def apply(b):
 assert digest(b)=='1d7d6d1560676a29742f56b8758190242321968555c4ffa518745a466dc53fae'
 s=b.decode()
 anchor='function ClubsView({'
 target='React.createElement(window.PokerAuthUI.PlayerId,{user,chips:directoryReady?'
 assert s.count(anchor)==s.count(target)==1
 js=(root/'wallet.js').read_text().replace('__COIN__','data:image/svg+xml;base64,'+base64.b64encode((root/'coin.svg').read_bytes()).decode())
 return s.replace(anchor,js+'\n'+anchor).replace(target,'React.createElement(WorldRewards477,{key:user.uid,uid:user.uid}), '+target).encode()
if __name__=='__main__':
 with tarfile.open(sys.argv[1]) as src,tarfile.open(sys.argv[2],'w') as dst:
  found=0
  for item in src:
   data=src.extractfile(item) if item.isfile() else None
   if item.name in ['index.html','./index.html']:
    b=apply(data.read());found+=1;item.size=len(b);data=io.BytesIO(b)
   dst.addfile(item,data)
  assert found==1
  print(digest(b))
