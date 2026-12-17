import hashlib, io, json, pathlib, re, sys, tarfile, urllib.request, zipfile
source, dest = sys.argv[1:]
destination = pathlib.Path(dest)
def sha(data): return hashlib.sha256(data).hexdigest()
def get_path(raw):
    refs = re.findall(r'<script\b[^>]*\bsrc="(assets/js/clubculation[^"?]*\.js)(?:\?[^"]*)?"', raw.decode())
    assert len(refs) == 1, refs
    return refs[0]
def describe(name, path, data):
    print(name, path, sha(data), len(data))
    text = data.decode()
    for marker in ('function reportAgency','function reportModel','function summaryModel'):
        i = text.find(marker)
        print(marker, text[i:i+900] if i >= 0 else 'absent')
    (destination / (name+'.js')).write_bytes(data)
with tarfile.open(source) as t:
    members = {m.name.removeprefix('./'):m for m in t.getmembers()}
    def read(path): return t.extractfile(members[path]).read()
    html = read('index.html')
    assert b'name="app-version" content="493"' in html
    path = get_path(html)
    web = read(path)
    live = urllib.request.urlopen('https://pokerten.com/'+path+'?reportAudit=493', timeout=30).read()
    assert sha(live)==sha(web),'Published asset differs from verified artifact'
    describe('web',path,web)
    m = json.loads(read('mobile-updates/android-13/latest.json'))
    assert m['version']=='0.478.32'
    z = read('mobile-updates/android-13/'+m['url'].rsplit('/',1)[1])
    assert sha(z)==m['checksum']
    with zipfile.ZipFile(io.BytesIO(z)) as native:
        p=get_path(native.read('index.html'))
        describe('android',p,native.read(p))
