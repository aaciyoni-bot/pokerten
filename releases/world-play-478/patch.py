import hashlib,tarfile,sys,io,base64
from pathlib import Path
root=Path(__file__).parent
digest=lambda b:hashlib.sha256(b).hexdigest()
def patch(b,native=False):
 assert digest(b)==('fe1a7cbc28ef8a70c35ff191259c63755e492304f906897fe781050d02ed556b' if native else '26000a74956b7251515d6e45daebabd4b6c07d3981fba84669fb9c7d4285758a')
 s=b.decode()
 js=(root/'wallet.js').read_text().replace('__COIN__','data:image/svg+xml;base64,'+base64.b64encode((root/'coin.svg').read_bytes()).decode())
 js=js+'\n'+(root/'play.js').read_text()+'\n'
 if not native:return (s[:s.index('function WorldRewards477(')]+js+s[s.index('function ClubsView('):]).encode()
 s=s.replace('function ClubsView({',js+'function ClubsView({')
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
 target='React.createElement(window.PokerAuthUI.PlayerId,{user,chips:directoryReady?'
 patch(target,"""React.createElement('button',{type:'button',onClick:onWorld,style:{display:'block',margin:'8px auto',background:'#153551',border:'1px solid #b79552',borderRadius:12,padding:'9px 16px',fontWeight:800,color:'#ffda77'}},'‹ WORLD'), """+target)
 patch("setCurrentView('lobby');","setCurrentView(viewRef.current==='clubs'?'world':'lobby');")
 tag="React.createElement('div',{className:'pt478-wallet'},"
 patch(tag,"React.createElement('button',{type:'button',className:'pt478-world',onClick:onWorld},'‹ WORLD'),"+tag)
 return s.encode()
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected native version')
 return s.replace(a,b)
