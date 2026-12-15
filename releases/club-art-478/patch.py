import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('82b8a988f9a29723048ea9e7329cfc77eb65b9082892fb1d199d16a7e40f4d19' if native else 'de5617cae876e4c6d5224728a8484558153f30141d872d93ff2cd16a7332c112')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 sub('function ClubsView({onWorld,',(root/'deck.part').read_text()+'\nfunction ClubsView({onWorld,')
 a=s.index('            c.logo?React.createElement',s.index("className:'desktop-club-enter'"))
 b=s.index('React.createElement(window.PokerUnions.Counts',a)
 sub(s[a:b],"            React.createElement(ClubArtwork,{club:c}),")
 sub("className:'blue-club-stage'},React.createElement(ClubRotaryCarousel","className:'blue-club-stage pc-stage'},React.createElement(ClubArtRail")
 a=s.index("renderCard:d=>React.createElement(React.Fragment,null,",s.index("className:'blue-club-stage pc-stage'"))
 b=s.index('        canArchiveClub(selected.c)',a)
 sub(s[a:b],"""renderCard:d=>React.createElement(React.Fragment,null,
        React.createElement(ClubArtwork,{club:d.c}),
        d.c&&React.createElement(window.PokerUnions.Counts,{club:d.c,card:unionCards[d.c.id]}),
        d.c&&React.createElement(window.PokerUnions.Badge,{club:d.c,card:unionCards[d.c.id]}))}),
""")
 sub('</head>','<style>'+(root/'deck.css').read_text().replace('ATLAS',base64.b64encode((root/'clubs.webp').read_bytes()).decode())+'</style></head>')
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
