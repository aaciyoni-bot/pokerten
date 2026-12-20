"""Guarded changes relative to web and native 515."""
from pathlib import Path
import extra
def assemble(source,client,digest):
    base=source
    changes=[]
    def one(old,new):
        nonlocal source
        if source.count(old)!=1 or old==new:
            raise RuntimeError('Unrecognized 515 source at '+old[:55])
        source=source.replace(old,new,1)
        changes.append((new,old))
    here=Path(__file__).resolve().parent
    js=(here/'launcher.js').read_text().replace('RUMMY_ASSET_PATH',client).replace('RUMMY_ASSET_DIGEST',digest)
    css=(here/'launcher.css').read_text()
    one('</head>','<style id="pt-rummy516">\n'+css+'</style>\n</head>')
    start=source.index('// POKERTEN Rummy 515.')
    end=source.index('// End of POKERTEN Rummy 515.',start)+len('// End of POKERTEN Rummy 515.')
    one(source[start:end],js.rstrip())
    for anchor,profile in [
        ("k==='RUMMY'?h(Rummy515,{key:JSON.stringify([k,uid])","profile"),
        ("h(Rummy515,{key:'rummy-'+uid,body:true","profile"),
        ("g.id==='rummy'?React.createElement(Rummy515,{","profile:user"),
        ("tab === 'rummy' && React.createElement(Rummy515,{","profile:user")
    ]:
        one(anchor,anchor.replace("Rummy515,{","Rummy516,{"+profile+","))
    check=source
    for after,before in reversed(changes):
        assert check.count(after)==1
        check=check.replace(after,before,1)
    assert check==base
    return extra.apply(source)
