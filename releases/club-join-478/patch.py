import hashlib,subprocess,json
from pathlib import Path
art={'assets/clubart10/'+f.name:f.read_bytes() for f in sorted((Path(__file__).parent/'art').glob('*.webp'))}
def require(c,m):
 if not c:raise ValueError(m)
require(len(art)==20,'Expected 20 designs')
def replace(s,a,b):
 require(s.count(a)==1,'Not unique '+a[:70])
 return s.replace(a,b)
def patch(b,native=False):
 require(hashlib.sha256(b).hexdigest()==('16b92f93470bb27f0306784a86e2460d0e845ff39445a59ce29454106fa3e6f1' if native else '74478f920ca46a436766d0357bd0d9e80b1b7c47d76fcb2b96c193a3a20e60c2'),'Unexpected index')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 a=s.index('  const ClubCard = ({',s.index('function ClubsView('))
 b=s.index('  return React.createElement("div", {\n    style: {\n      overflowX:',a)
 s=s[:a]+"""  const ClubCard=({c,action})=>React.createElement('section',{className:'pk-code-result',role:'region','aria-label':'Club search result'},
    React.createElement('strong',{dir:'auto'},clubDisplayName(c)),
    React.createElement('small',{dir:'ltr'},'ID '+clubCode(c.id)),action);
"""+s[b:]
 sub('function ClubsView({onWorld,',"""function clubDisplayName(c){return typeof c?.name==='string'&&c.name.trim()?c.name.trim():'Club '+clubCode(c?.id)}
function ClubsView({onWorld,""")
 sub('const countClubs=[...new Map([...visibleClubs,foundClub].filter(Boolean)', 'const countClubs=[...new Map(visibleClubs.filter(Boolean)')
 sub('    setFoundClub(hit);',"""    document.getElementById('clubCodeIn')?.blur();
    setFoundClub({id:hit.id,name:clubDisplayName(hit)});""")
 sub("const theme=club?({3043941353:0,1842816933:1,1942157370:2}[n]??hash(club.id)%3):3;", """const theme=club?({3043941353:0,1842816933:1,1942157370:2}[n]??(4+hash(club.id)%20)):3;
 const picture=clubArtFiles[theme-4];""")
 sub('function ClubArtwork({club}){','const clubArtFiles='+json.dumps(list(art))+';\nfunction ClubArtwork({club}){')
 sub("className:'pc-art pc-'+theme", """className:'pc-art pc-'+theme,style:picture?{'--club-photo':'url("'+picture+'")'}:undefined""")
 sub('</head>',"""<style>
.pc-art[style*="--club-photo"]:before{background:linear-gradient(90deg,#020d1bc4,#04132255 42%,transparent 67%),var(--club-photo) center/cover no-repeat}
.pc-4,.pc-8,.pc-10,.pc-11,.pc-14,.pc-18,.pc-21{color:#ffda8a}
.pc-5,.pc-16{color:#7fffd9}.pc-7,.pc-15,.pc-17{color:#e9baff}.pc-12,.pc-19{color:#ff97a6}
.pc-art[style*="--club-photo"] .pc-title span:last-child{color:inherit}
.pk-code-result{display:grid;gap:7px;width:min(100%,400px);margin:6px auto 12px;padding:14px;border-radius:14px;border:1px solid #477997;background:#0b2336;color:#fff;text-align:center;overflow-wrap:anywhere}
.pk-code-result strong{font-size:20px}.pk-code-result small{color:#b1daf4;letter-spacing:2px}
body.poker-theme #root .pk-code-result button{background:linear-gradient(#a5e7ff,#63b4f0)!important;color:#041421!important;border-radius:10px;min-height:46px;font-weight:800}
</style></head>""")
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
