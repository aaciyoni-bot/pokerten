"""Web-only release. Preserve the previous Android channel and all game code."""
from hashlib import sha256
from pathlib import Path
import subprocess, json

here=Path(__file__).resolve().parent
script='assets/js/app-update.js'
release='assets/release.json'
ota='mobile-updates/android-13/latest.json'
prior={
  'index.html':'78016d7519988f8a93f51cde3b3b2a1af4b3d7dfccabab9d8d9ecb21a9e65c05',
  release:'6b6404444607b87c72c614e746d91b3ec5fc9cccf1a275fec482cb8c14be0d44',
  script:'f68ec54b5ec61465d7ed0d5fe8811caadfd3c328b70689f8958db4afaa9d581a',
  ota:'59f85057a1d9833925ea480133f05559cad7a77e1b1544437601ced473ef8d21'
}

def build(root):
    def hashes():
        return {f:sha256((root/f).read_bytes()).hexdigest() for f in prior}
    def update(f, changes):
        data=(root/f).read_bytes()
        for old,new in changes:
            assert data.count(old)==1
            data=data.replace(old,new)
        (root/f).write_bytes(data)
    before=hashes()
    assert before==prior,(before,prior)
    original=(root/script).read_bytes()
    next_script=(here/'app-update520.js').read_bytes()
    assert original.split(b'  function start(){')[1]==next_script.split(b'  function start(){')[1]
    assert b"Update ready. Return to the lobby to update." not in next_script
    assert next_script.count(b'root.location.replace(')==1
    assert b'if(atTable()||started!==generation){hide();return paused;}' in next_script
    subprocess.run(['node','--check','-'],input=next_script,check=True)
    (root/script).write_bytes(next_script)
    update('index.html',[(b'name="app-version" content="519"',b'name="app-version" content="520"'),
                         (b'assets/js/app-update.js?v=519',b'assets/js/app-update.js?v=520')])
    update(release,[(b'"version": 519',b'"version": 520')])
    checks=hashes()
    assert {k for k in checks if before[k]!=checks[k]}=={'index.html',release,script}
    return dict(before=before,checks=checks,manifest=json.loads((root/ota).read_bytes()))

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Assertions are required')
    report=build(Path('site'))
    Path('report.json').write_text(json.dumps(report,sort_keys=True))
    print('Website 520',report['checks'])
