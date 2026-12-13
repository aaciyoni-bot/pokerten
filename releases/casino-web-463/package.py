"""Build a web-only 463 Pages archive from the exact published 462 + Android 0.462.1.
Source: releases/casino-beta at bffa947ebd4df7d55419657322e39d1ef4f4e0e8.
No root checkout, Firestore changes, club activation or native release.
"""
import hashlib,json,sys,tarfile,io,copy
from pathlib import Path
PREVIOUS='a113dc5181c62d2560524b41fda30b128f6e05ee66a8b46d36ffcb31ddfc970e'
OTA='7d150821c1355a2d9cb3de20ae277ec555b052ce850ac6b76759761f5e14174f'
FILES={
    "assets/js/clubculation.js": "723d50884b7f82b961f2c01be8f81c818a59a78554d3a4ccbb981f875a64cfc1",
    "assets/js/poker-settlement-ui.js": "089e544bf18ea0d1f8af99ef39ff75cac1ce317920f03985b82312e5af0cea08",
    "assets/release.json": "ee87e3c724ba0586179a76f771997bc479a88d1da55724fc862d309bbe18a8ff",
    "casino/api.js": "c192d6e8b1df8f49c89d9aad86704044f72fec6b8809dd14e1975e0d21e65dee",
    "casino/assets/poker-deck-ivory.webp": "af535f836589cf22f5ff48f7d0f2eda610213b601bac86f4de936bb71aa6d0f1",
    "casino/assets/pokerten-half-table.webp": "b722c935b0850d3e9db0b43ce773fdb31f782dc3ff130bfea88b29b68110f1bb",
    "casino/casino-lobby.css": "db2c77d156fbba4b7443be5fb9e1cdb08f2aa2bec5e80bf321a812dc460ac4be",
    "casino/dealers.webp": "870bc1f283ae2bb640b1046a22f8437a27ea690a6478731e644ccc2681b6c9a7",
    "casino/index.html": "fb961dba5892af5f3ac4d91d81d029206514dd5b8fc79cc76a39f74e2cfe4409",
    "casino/lobby.js": "61165e85de033a84d33827a9c34a3ff488fc450dc794a84070ed309fd4c76c8e",
    "casino/shared.css": "1e87e93e7687d2bbb1d80c4fd4925be9be5d7b432c086d8c21c0170e5bd1079e",
    "casino/style.css": "7d1522000d18e1f5cf07f5c4b9d42b7d77c852c4023a446f09f00d6eca947110",
    "casino/table.html": "bf4d663d9f6ebee965dde602c4f0c7d9b7defac2d858f1f804a05fe9ef383b67",
    "casino/table.js": "a75d5c9c2591b1d92cdfac8f41bd2dcc04f4472931a7267983eca071fa8ed45b",
    "casino/ui-values.js": "71de49f0429692137db2a2ce5dbd3547b44e0d117b6175821be3da9613052aac",
    "index.html": "7c72860f7c9f74d6b8b05eaf7a5245937b4ea04a6273c89276efdfd5c9c18323",
    "sw.js": "70991f86d4e49e8f10f3e212754074e917fc06dd6285fbfa23231f1f68d87264",
    "update.html": "d898b8eb8bbcdad79816b04ed312411845d621bf734408cbc8d63f565dce8ecc"
}
def check(cond,msg):
    if not cond:raise ValueError(msg)
def digest(data):return hashlib.sha256(data).hexdigest()
def pack(before,site,output):
    with before.open('rb') as stream:check(hashlib.file_digest(stream,'sha256').hexdigest()==PREVIOUS,'Unrecognized release base')
    changes={}
    for name,pin in FILES.items():
        file=site/name
        check(file.is_file() and not file.is_symlink(),name)
        body=file.read_bytes();check(digest(body)==pin,'File changed after review: '+name)
        changes['./'+name]=body
    with tarfile.open(before) as old:
        previous=set(old.getnames())
        check(len(previous)==len(old.getmembers()),'Duplicate entries')
        check(not any(name.startswith('./casino/') for name in previous),'Casino already present')
        check({k for k in changes if k in previous}=={'./'+f for f in ['index.html','assets/release.json','assets/js/poker-settlement-ui.js','assets/js/clubculation.js','sw.js','update.html']},'Unexpected changed paths')
        check(old.extractfile('./CNAME').read().strip()==b'pokerten.com','Wrong domain')
        additions={'./casino/','./casino/assets/'}
        with tarfile.open(output,'w') as new:
            for member in old:
                check(member.isfile() or member.isdir(),'Links not permitted')
                if member.name not in changes:
                    new.addfile(copy.copy(member),old.extractfile(member) if member.isfile() else None)
                    continue
                body=changes[member.name]
                updated=copy.deepcopy(member);updated.size=len(body);updated.pax_headers={}
                new.addfile(updated,io.BytesIO(body))
            for path in sorted(additions | (changes.keys()-previous)):
                entry=tarfile.TarInfo(path);entry.mtime=old.getmember('./index.html').mtime
                if path in additions:
                    entry.type=tarfile.DIRTYPE;entry.mode=0o755;new.addfile(entry)
                else:
                    body=changes[path];entry.mode=0o644;entry.size=len(body);new.addfile(entry,io.BytesIO(body))
        with tarfile.open(output) as new:
            expected=previous|set(changes)|{x.rstrip('/') for x in additions}
            check(set(new.getnames())==expected and len(expected)==len(new.getmembers()),'File list changed')
            for member in new:
                if member.isdir():continue
                k=member.name;now=new.extractfile(member).read()
                if k in changes:check(now==changes[k],k)
                else:check(now==old.extractfile(k).read(),k)
            channel='./mobile-updates/android-13/'
            cfg=json.load(new.extractfile(channel+'latest.json'))
            check(cfg['version']=='0.462.1' and cfg['checksum']==OTA and cfg['runtime']=='android-13','Android manifest')
            check(digest(new.extractfile(channel+'0.462.1-'+OTA[:16]+'.zip').read())==OTA,'Android bundle')
            check(json.load(new.extractfile('./assets/release.json'))['version']==463,'Web release')
            print('Verified web 463: 6 updated files + 12 new Casino assets. Other files, all Android updates and domain unchanged.')
if __name__=='__main__':pack(*map(Path,sys.argv[1:]))
