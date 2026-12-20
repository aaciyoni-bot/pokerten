"""Add Rummy cards at the existing WORLD and club genre rails."""
import hashlib
from pathlib import Path

def patch(root, asset, artwork):
    page=root/'index.html'
    source=page.read_text(encoding='utf-8')
    def one(a,b):
        nonlocal source
        if source.count(a)!=1:
            raise RuntimeError(f'{page} needs review at {a[:95]!r}')
        source=source.replace(a,b,1)
    here=Path(__file__).resolve().parent
    css=(here/'launcher.css').read_text().replace('RUMMY_ART_PATH',artwork)
    js=(here/'launcher.js').read_text().replace('RUMMY_ASSET_PATH',asset).replace('RUMMY_ASSET_DIGEST',hashlib.sha256((root/asset).read_bytes()).hexdigest())
    one('</head>','<style id="pt-rummy514">\n'+css+'</style>\n</head>')
    marker='function WorldPlay({uid,initial,onBalance,profile,wallet,layout,header,onClubs,paused}){'
    one(marker,js+'\n'+marker)
    world="""['DURAK','Durak'],['casino','Casino'],['mtt','Tournaments']].map(([k,n])=>
   h('button'"""
    one(world,"""['DURAK','Durak'],['RUMMY','Rummy'],['casino','Casino'],['mtt','Tournaments']].map(([k,n])=>
   k==='RUMMY'?h(Rummy514,{key:JSON.stringify([k,uid]),uid,scope:'world',paused,onReturn:()=>refresh(true)}):
   h('button'""")
    club="""    n: durakTables.length
  }, {
    id: 'tours', label: 'Tournaments'"""
    one(club,"""    n: durakTables.length
  }, {id:'rummy'}, {
    id: 'tours', label: 'Tournaments'""")
    one('  }].map(g => React.createElement("button", {\n    key: g.id,','''  }].map(g => g.id==='rummy'?React.createElement(Rummy514,{
    key:JSON.stringify([g.id,user.uid,CLUB_ID]),uid:user.uid,scope:CLUB_ID
  }):React.createElement("button", {
    key: g.id,''')
    page.write_text(source,encoding='utf-8',newline='\n')
