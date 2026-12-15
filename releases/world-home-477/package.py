import hashlib,tarfile,sys,io,base64
from pathlib import Path
root=Path(__file__).parent
digest=lambda b:hashlib.sha256(b).hexdigest()
def apply(b):
 assert digest(b)=='23b991c5874071049270e8abe5615a7c6d23bca516c08068927ea79463524119'
 s=b.decode()
 js=(root/'wallet.js').read_text().replace('__COIN__','data:image/svg+xml;base64,'+base64.b64encode((root/'coin.svg').read_bytes()).decode())
 s=s[:s.index('function WorldRewards477(')]+js+s[s.index('function ClubsView('):]
 def patch(a,b,n=1):
  nonlocal s
  assert s.count(a)==n,a
  s=s.replace(a,b)
 patch("view === 'auth' ? 'clubs' : view","view === 'auth' ? (openClubReports.current ? 'clubs' : 'world') : view",2)
 patch("!['auth', 'clubs'].includes(currentView)","!['auth', 'clubs', 'world'].includes(currentView)")
 patch("!['auth', 'clubs', 'pending'].includes(currentView)","!['auth', 'clubs', 'world', 'pending'].includes(currentView)")
 patch("currentView !== 'clubs' && React.createElement(ClubShellNav","!['world','clubs'].includes(currentView) && React.createElement(ClubShellNav")
 patch("currentView === 'clubs' && dbUser && React.createElement(ClubsView, {","""currentView === 'world' && dbUser && React.createElement(WorldRewards477, {
    key:dbUser.uid,uid:dbUser.uid,username:dbUser.username,onClubs:()=>changeView('clubs')
  }), currentView === 'clubs' && dbUser && React.createElement(ClubsView, {
    onWorld:()=>changeView('world'),""")
 patch('function ClubsView({','function ClubsView({onWorld,')
 patch('React.createElement(WorldRewards477,{key:user.uid,uid:user.uid})',"""React.createElement('button',{type:'button',onClick:onWorld,style:{display:'block',margin:'8px auto',background:'#153551',border:'1px solid #b79552',borderRadius:12,padding:'9px 16px',fontWeight:800,color:'#ffda77'}},'‹ WORLD')""")
 patch("setCurrentView('lobby');","setCurrentView(viewRef.current==='clubs'?'world':'lobby');")
 return s.encode()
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
