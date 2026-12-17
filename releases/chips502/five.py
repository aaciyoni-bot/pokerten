"""Use the existing club poker renderer for every FIVE-O pot and waiting entry."""
from pathlib import Path
import sys,hashlib
anchor='/* FIVE-O entry and pot. Reuse the table'
end='.ft-table .ft-wait{justify-content:space-around}'
art='function FiveChipStacks({amount}){'
table='function FiveTable({t,act,busy,notice,back,now}){'
old='pot>0&&h(FiveChipStacks,{amount:pot})'
new='pot>0&&h(CasinoChipStack,{amount:pot,scale:waiting?1.65:.78,showLabel:false,unit:1})'
def patch(s):
    if new in s and art not in s and '.ft-piles' not in s:return s
    assert all(s.count(x)==1 for x in (anchor,end,art,table,old,'function CasinoChipStack({','function pokerChipValues('))
    i=s.index(anchor); j=s.index(end,i)
    # Only remove the entry and pot overrides. The rest of the table stays unchanged.
    region=s[i:j]
    keep=region[region.index('.ft-table .ft-wait .ft-pot{flex-direction:column;gap:8px}'):]
    keep='\n'.join(line for line in keep.split('\n') if '.ft-piles' not in line)
    a=s.index(art); b=s.index(table,a)
    assert s[a:b].rstrip().endswith('}') and s[a:b].count('function ')==1
    s=(s[:i]+keep+s[j:a]+s[b:]).replace(old,new)
    assert 'FiveChipStacks' not in s and 'ft-piles' not in s and s.count(new)==1
    return s
if __name__=='__main__':
    for f in map(Path,sys.argv[1:]):
        before=f.read_bytes()
        out=patch(before.decode())
        assert out==patch(out)
        if out.encode()!=before:f.write_bytes(out.encode())
