"""Display actual recorded rake for direct club players; no wallet or server writes."""
from pathlib import Path
import hashlib,re,subprocess,sys
def sha(data):return hashlib.sha256(data).hexdigest()
def once(source,old,new):
    assert source.count(old)==1, (old[:100],source.count(old))
    return source.replace(old,new,1)
def locate(root):
    root=Path(root)
    page=(root/'index.html').read_text()
    matches=re.findall(r'src=["\'](assets/js/clubculation[^"\']*\.js)(?:\?v=([a-f0-9]+))?["\']',page)
    assert len(matches)==1,matches
    rel,tag=matches[0]
    raw=(root/rel).read_bytes()
    if tag: assert sha(raw).startswith(tag),(rel,tag,sha(raw))
    return rel,tag,page,raw
def fix(raw):
    text=raw.decode()
    a=text.index('function summaryModel(')
    b=text.index('function agreementRate(',a)
    model=text[a:b]
    old="      if (id === 'club' || !inScope(id)) continue;\n      const group = groups.get(id) || new Map();"
    new="""      if (!inScope(id)) continue;
      const group = groups.get(id) || new Map();
      // Direct members have no commission recipient: 100% of their recorded
      // cash rake belongs to the club, not an agent, in every report period.
      if (id === 'club') {
        for (const p of group.values()) p.cashRake = Number.isSafeInteger(p.rake) ? p.rake : null;
        continue;
      }"""
    model=once(model,old,new)
    model=once(model,"const cashRate = !frozen && selectedAgent ? agreementRate(terms?.get(selectedAgent)) : null;",
               "const cashRate = selectedAgent === 'club' ? 100 : !frozen && selectedAgent ? agreementRate(terms?.get(selectedAgent)) : null;")
    fixed=(text[:a]+model+text[b:]).encode()
    subprocess.run(['node','--check','-'],input=fixed,check=True)
    return fixed
def patch(root):
    root=Path(root)
    asset,tag,page,raw=locate(root)
    new=fix(raw)
    # New content-addressed filename avoids stale caches, retaining old rollback.
    target='assets/js/clubculation-rake536-'+sha(new)[:16]+'.js'
    before=asset+('?v='+tag if tag else '')
    after=target+'?v='+sha(new)[:12]
    page=once(page,before,after)
    assert not (root/target).exists()
    (root/target).write_bytes(new)
    (root/'index.html').write_text(page)
    return {'asset':asset,'base':sha(raw),'target':target,'digest':sha(new)}
if __name__=='__main__':
    import json
    for root in sys.argv[1:]:
        print(json.dumps(patch(root)))
