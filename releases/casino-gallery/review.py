from pathlib import Path
import sys, json, hashlib, zipfile
p=Path(sys.argv[1])
h=hashlib.sha256
def check(ok):
    if not ok:raise ValueError('Unrecognized Android update')
m=json.loads((p/'latest.json').read_bytes())
z=p/m['url'].split('/')[-1]
check(m['version']=='0.463.1' and m['runtime']=='android-13' and (m['minNativeBuild'], m['maxNativeBuild'])==(13,15))
check(0<z.stat().st_size==m['size']<50_000_000)
check(h(z.read_bytes()).hexdigest()==m['checksum'])
check(m['url']=='https://pokerten.com/mobile-updates/android-13/0.463.1-'+m['checksum'][:16]+'.zip')
with zipfile.ZipFile(z) as bundle:
    check(bundle.testzip() is None)
    check(len(bundle.namelist())==len(set(bundle.namelist()))==373)
    # Match the reviewed decoded tree, not an encoder-specific zip stream.
    content=h(b''.join(k.encode()+b'\0'+h(bundle.read(k)).digest() for k in sorted(bundle.namelist()))).hexdigest()
    check(content=='330c8be11972a3b32a8269a0ec53dd748410f48543c0901f077e0fd57a0ea2a4')
    check(b'function watchAccountChanges(load)' in bundle.read('index.html'))
    check(b'setInterval(load,30000)' not in bundle.read('index.html'))
print('Verified all 373 entries in Android 0.463.1,', m['size'], 'bytes; SHA-256', m['checksum'])
