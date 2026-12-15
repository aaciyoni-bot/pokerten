import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('59ca9918154a647176e242aad62173610bd7b4773f3225bced9394f37bc5d991' if native else '37cf1de739334f075cd7a9369e6589238d92fc4c06fcbcedf61b878da4c07233')
 s=b.decode()
 brand=(root/'club-wordmark.b64').read_text().strip()
 require(hashlib.sha256(base64.b64decode(brand,validate=True)).hexdigest()=='89b57fff60ec11b7ef0545e12136bcaeb5c10f6d3886bc4795e8a34a16ad037f','Wrong club wordmark')
 s=replace(s,"h('img',{src:'assets/brand/orbital-icon192.png?v=477',alt:'POKERTEN',width:38,height:38})","h('span',{role:'img','aria-label':'POKERTEN',className:'pt-club-wordmark',style:{backgroundImage:'url(data:image/webp;base64,"+brand+")'}})")
 s=replace(s,'uid:dbUser.uid,username:dbUser.username,onClubs:', 'uid:dbUser.uid,profile:dbUser,username:dbUser.username,onClubs:')
 js=(root/'rewards.js').read_text().replace('__COIN__','data:image/svg+xml;base64,'+base64.b64encode((root/'coin.svg').read_bytes()).decode())
 s=s[:s.index('function WorldRewards477(')]+js+'\n'+(root/'play.js').read_text()+'\n'+s[s.index('function ClubsView('):]
 s=replace(s,'</head>','<style id="world4783">'+(root/'style.css').read_text()+'</style></head>')
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
