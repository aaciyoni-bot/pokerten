import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('0e03481e7418157d3747679f1357f3b5026b4b5462ac647399bedec74f0cd4dc' if native else 'cde750c1a736b94e84debe24979043cfd21acbac55175eb5a292b69fe36f72c4')
 s=b.decode()
 s=replace(s,'profile:dbUser,username:dbUser.username,onClubs:',"profile:dbUser,username:dbUser.username,clubs:clubsList,members:myMems,ready:clubsReadyUid===dbUser.uid&&membershipsReadyUid===dbUser.uid,onEnter:enterClub,onClubs:")
 s=replace(s,'function WorldRewards477({uid,username,profile,onClubs})','function WorldRewards477({uid,username,profile,onClubs,clubs=[],members=[],ready=false,onEnter})')
 s=replace(s,"h('button',{type:'button',onClick:onClubs,'aria-label':'MY CLUBS'},'‹ My Clubs')","h('span',{'aria-hidden':true})")
 s=replace(s,"h('div',{className:'ww-cash'},h(WCoin),wallet?wFormat(wallet.balance):'—')),buttons)",(root/'rows.part').read_text().strip())
 s=replace(s,'</head>','<style id="world4784">'+(root/'rows.css').read_text()+'</style></head>')
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
