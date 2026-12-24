from pathlib import Path
from hashlib import sha256
import re, sys, subprocess
ROOT=Path(__file__).resolve().parent
WEB='44d66d7c1c3bee9dccbf409bde70d14867550ad9611a3eab8a95f4e6964a09f0'
NATIVE='bcf8d9349325cdabc045f4cb8167fceb44d7070175716dc747fbc52723e42bd0'
def sha(data):return sha256(data).hexdigest()
def exact(data,old,new):
    if data.count(old)!=1:raise ValueError(f'Expected exactly one {old[:100]!r}, got {data.count(old)}')
    return data.replace(old,new,1)
def patch(s):
    anchor='function PlayerWallet('
    assert s.count(anchor)==1
    a=s.index(anchor);b=s.index('\nfunction ClubShellNav(',a)
    old=s[a:b]
    marker="h('div',{className:'classic-wallet-service"
    assert old.count(marker)==1
    assert 'function playerHistoryDayStart(' in s
    assert 'const pokerCommand=' in s
    assert "const scope=user.uid+':'+CLUB_ID" in old
    replacement=exact(old,marker,"h(WalletPeriod534,{key:scope,user,clubId:CLUB_ID}),\n      "+marker)
    helper=(ROOT/'wallet-period.js').read_text()
    assert 'function WalletPeriod534(' not in s
    new=s[:a]+helper+'\n'+replacement+s[b:]
    # Exact inverse proves that every byte outside the Wallet addition is preserved.
    assert new.replace(helper+'\n','',1).replace("h(WalletPeriod534,{key:scope,user,clubId:CLUB_ID}),\n      ",'',1)==s
    pairs=lambda x:[(m.group(1),m.group(2)) for m in re.finditer(r'<script\b([^>]*)>(.*?)</script\s*>',x,re.S|re.I)]
    before,after=pairs(s),pairs(new);assert len(before)==len(after)
    changes=0
    for (a,x),(b,y) in zip(before,after):
        assert a==b
        if x!=y:
            changes+=1
            subprocess.run(['node','--input-type='+('module' if 'type="module"' in a else 'commonjs'),'--check','-'],input=y.encode(),check=True)
    assert changes==1
    return new
if __name__=='__main__':
    source=Path(sys.argv[1]);out=Path(sys.argv[2]);raw=source.read_bytes()
    assert sha(raw) in (WEB,NATIVE),'Not the verified release 532'
    out.write_bytes(patch(raw.decode()).encode())
    print('Wallet-only diff verified:',sha(out.read_bytes()))
