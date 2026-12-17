"""Apply to the assembled client, never to the obsolete repository index."""
from pathlib import Path
import sys, base64
HERE = Path(__file__).resolve().parent
def patch(original):
    s = original
    def edit(old,new):
        nonlocal s
        if s.count(old) != 1: raise ValueError('Incompatible client: '+old[:90])
        s=s.replace(old,new)
    if 'function FiveLobby(' in s: raise ValueError('FIVE-O already installed')
    for marker in ['function WorldCardRoom491(', 'function WBrand(', 'const PCard =', 'const playSnd =', 'pt-club-genres']:
        if marker not in s: raise ValueError('Missing POKERTEN dependency: '+marker)
    style='\n'.join((HERE/k).read_text() for k in ['lobby.css','table.css'])
    logo=(HERE/'five-o.webp').read_bytes()
    if not logo.startswith(b'RIFF') or logo[8:12]!=b'WEBP': raise ValueError('Invalid FIVE-O artwork')
    style=style.replace('__FIVE_ART__',base64.b64encode(logo).decode('ascii'))
    code='\n'.join((HERE/k).read_text() for k in ['lobby.js','table.js','observer.js'])
    edit('</head>','<style id="pt-five-o">'+style+'</style>\n</head>')
    edit('function WorldCardRoom491(',code+'\nfunction WorldCardRoom491(')
    edit("['DURAK','Durak'],['casino','Casino'],['OFC','Chinese Poker']", "['OFC','Chinese Poker'],['FIVEO','FIVE-O'],['DURAK','Durak'],['casino','Casino']")
    edit("key:k,'data-category':k,'aria-pressed':","key:k,'data-category':k,'aria-label':n,'aria-pressed':")
    edit("['OFC','DURAK'].includes(filter)?filter:mode","['OFC','DURAK','FIVEO'].includes(filter)?filter:mode")
    edit("const practice=['DURAK','OFC'].includes(k);","const practice=['DURAK','OFC','FIVEO'].includes(k);")
    edit("mode==='lobby'&&roomList(),","""mode==='lobby'&&(filter==='FIVEO'?
   h(FiveLobby,{key:'world-'+uid,uid,scope:'world',blocked:!!state.seat||!!state.registered,paused,onWallet:n=>onBalance(w=>w.balance===n?w:{...w,balance:n})}):roomList()),""")
    start=s.index("    id: 'tours',",s.index("className: 'pt-genres pt-club-genres'"))
    end=s.index("  }].map(g",start)
    tours,durak,ofc=s[start:end].split('  }, {\n')
    if "id: 'durak'" not in durak or "id: 'ofc'" not in ofc: raise ValueError('Unexpected POKERTEN carousel')
    edit(s[start:end], '  }, {\n'.join([ofc,"    id:'fiveo', label:'FIVE-O', icon:'fa-layer-group', n:0\n",durak,tours]))
    edit('"aria-pressed": tab === g.id,','"aria-pressed": tab === g.id, "aria-label":g.label,')
    edit("durak:'DURAK',ofc:'OFC',tours:'mtt'", "durak:'DURAK',ofc:'OFC',fiveo:'FIVEO',tours:'mtt'")
    edit("})(), tab === 'ofc' && React.createElement(","""})(), tab === 'fiveo' && React.createElement(FiveLobby,{
    key:'fiveo-'+CLUB_ID+'-'+user.uid,scope:CLUB_ID,uid:user.uid
  }), tab === 'ofc' && React.createElement(""")
    edit('if(window.ptWorldCasinoHistory)return window.ptWorldCasinoHistory(event);',
         'if(window.ptFiveBack)return window.ptFiveBack();\n      if(window.ptWorldCasinoHistory)return window.ptWorldCasinoHistory(event);')
    return s

if __name__ == '__main__':
    src,dst = map(Path,sys.argv[1:])
    dst.write_text(patch(src.read_text()))
