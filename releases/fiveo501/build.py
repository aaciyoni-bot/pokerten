"""Build web 501 and Android OTA 0.478.38 from the verified 500 release."""
from pathlib import Path
import hashlib, json, re, shutil, zipfile
import subprocess, sys

if not __debug__:
    raise RuntimeError('Python assertions must be enabled')
patches = Path(__file__).resolve().parent

web = Path('site')
native = Path('native')
native.mkdir()
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
old, new = '0.478.37', '0.478.38'
oldzip = 'f65b4e4b9dbd1f5f532bab58996b47aa83fc75ea8d7e4b686f3e8722b2773717'
report_js = 'assets/js/clubculation-498.js'
native_js = 'assets/js/native-update.js'
settlement = 'assets/js/poker-settlement-ui.js'
table_js = 'assets/js/poker-union-tables.js'
union_js = 'assets/js/poker-unions.js'
web_index = '1f4fc9572fd1aa11547b56f6362b78a2bb418da2bba48ff04287f00ba26de833'
app_index = '48dc6f2c2c4fb958459fd9e9ff42440b2c9ae0aa171f047204237e5cf323d0d1'
web_report = '66e7ad33a4f2a597daa7c60137efd7da81dd8e355516e1aa0a5cf50479ef1c1c'
app_report = 'f63fb1e151d979d0bd67494ac3117512243d99ac90ad39eca60cf59beeffdf9a'

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def replace(text, old_text, new_text):
    assert text.count(old_text) == 1, old_text
    return text.replace(old_text, new_text, 1)

def change(root, is_web):
    f = root/'index.html'
    assert sha(f) == (web_index if is_web else app_index)
    assert sha(root/report_js) == (web_report if is_web else app_report)
    assert sha(root/settlement) == 'c8701a3634699125bbed84f601364f638e3d789403b9295b812f59b36eea25f2'
    assert sha(root/union_js) == 'dd2a7bfd592eae1dd9eed6da4ae12747c5d7ab9aac80a047c6d6d1522073630d'
    assert sha(root/table_js) == '5187cf87f4a04493c354bb0c59ad1054d38efbc695cf61a346a59c210c88417a'
    old_html = f.read_text()
    for script in ('chips.py', 'options.py', 'club.py', 'wake.py', 'extras.py'):
        target = patches / script
        subprocess.run([sys.executable, '-B', str(target), str(f.resolve())], check=True)
    subprocess.run([sys.executable, '-B', str(patches/'casino.py'), str((root/'casino/index.html').resolve())], check=True)
    s = f.read_text()
    assert all(x in s for x in ['function WorldGallery501(', 'worldWatchReady', 'worldWatchList', 'clubBotVersion', 'autoAt', 'if(timed&&op.current', 'Open quick play'])

    assert "useDurakOpening500" in s and 'const startRef=React.useRef(null)' in s
    for stale in ['Two ready players','Tap Ready','Waiting for another ready player',"move('ready')","button('READY'","'Ready ✓'","'Auto-start from '"]:
        assert stale not in s, stale
    assert "pkFindClubByCode" in s and "PokerUnions.Discovery" not in s
    assert s != old_html
    if is_web:
        s = replace(s, 'name="app-version" content="500"', 'name="app-version" content="501"')
        s = replace(s, 'app-update.js?v=500', 'app-update.js?v=501')
        release = root/'assets/release.json'
        r = json.loads(release.read_text())
        assert r['version'] == 500
        release.write_text(json.dumps({**r, 'version':501}, indent=2)+'\n')
    else:
        p = root/native_js
        assert sha(p) == 'e676f3126118242a7c0485364064a46615f93abfb5477e23623bfe349010f774'
        p.write_text(replace(p.read_text(), old, new))
        subprocess.run(['node','--check',str(p)],check=True)
    f.write_text(s)
    for name in (settlement,report_js):
        assert s.count(f'src="{name}?v={sha(root/name)[:12]}"') == 1, name
    for marker in ('world-clubs493', 'world-scratch492', 'world-rewards490', 'worldFeatures',
                   'function FiveLobby(', 'function FiveMonitor(', "fx('fiveOAdmin'", "fx('fiveO'",
                   "tab === 'fiveo' && React.createElement(FiveLobby", "h(FiveLobby,{key:'world-'+uid",
                   'function WorldCardRoom491(', 'function PrivateDiscards495(', 'data-ofc-stage',
                   'function Rainbow495(', 'function ptCardRelease498(', 'function CardOversight497('):
        assert marker in s, marker
    for marker in ('function FiveChipStacks(', 'ft-piles', 'spectateList', "action:'spectate'",
                   'vsBot:true', 'publicOnly:true', 'fivePublicViewValid(', 'fo-watch-toggle', 't.autoAt'):
        assert marker in s, marker
    assert 'pot>0&&h(CasinoChipStack,{amount:pot,scale:.56' not in s
    # Check the complete compiled game script without running production services.
    start = s.rindex('<script>',0,s.index('function FiveLobby(')) + len('<script>')
    compiled = s[start:s.index('</script>',start)]
    assert 'function FiveLobby(' in compiled and 'function FiveTable(' in compiled
    subprocess.run(['node','--check','-'],input=compiled,text=True,check=True)
    # Preserve the existing cash, OFC and tablet control paths.
    for start, stop in [
        ('<style id="world-games491">', '</style>'),
        ('<style id="pt-fast-tap">', '</script>'),
        ('function SeatReturnCard(', 'function WorldPlay('),
        ('function actions(){    const minRaiseTo=o.min;', 'function field()'),
        ('function OFCTable(', 'const TOUR_SIZE'),
    ]:
        a = old_html.index(start)
        b = old_html.index(stop, a) + len(stop)
        assert old_html[a:b] in s, start
    assert not any(k in s for k in ('PTFivePreview','Practice CPU','demo.js"></script>','rules.js"></script>'))
    print('Package verified:', 'web' if is_web else 'Android', sha(f), sha(root/report_js))

guards = ['index.html','assets/release.json','sw.js',manifest,'radiance485.css',settlement,report_js,union_js,table_js,
          'backoffice.html','he.html','update.html',
          'assets/js/clubculation-480.js','assets/design/poker-deck-ivory.webp',
          'casino/index.html','casino/world483.html','casino/table.html']
guards += ['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before = {k:sha(web/k) for k in guards}
m = json.loads((web/manifest).read_text())
assert before[manifest] == 'fc299f52a2554708c9e25918515d8ce6ae619cc39cbd74310fc7992a6edca789'
assert before['assets/release.json'] == '7248513110aa7c166aac544601fe06d71f1a5aa5396e52536be3016ac0982f97'
assert m['version'] == old and m['runtime'] == 'android-13'
assert (m['minNativeBuild'],m['maxNativeBuild']) == (13,16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['size'] == 27871467
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert sha(prior) == oldzip == m['checksum'] and prior.stat().st_size == m['size']
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts and '\\' not in k for k in names)
    z.extractall(native)
assert json.loads((native/'assets/release.json').read_text())['version'] == 478
change(web, True)
change(native, False)
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    # Fixed timestamps ensure the tested OTA and production OTA have the same hash.
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,17,0,0,0)), file.read_bytes(),
                       compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
size = out.stat().st_size
assert size < 50_000_000
with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as src:
    assert z.testzip() is None
    previous = {k for k in names if not k.endswith('/')}
    assert set(z.namelist()) == previous
    assert {k for k in previous if z.read(k) != src.read(k)} == {'index.html', native_js, 'casino/index.html'}
checksum = sha(out)
path = channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out, web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
total = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
candidates = []
for f in (web/channel).glob('0.*.zip'):
    version = f.name.split('-')[0]
    if f in [prior,web/path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):
        continue
    candidates.append((tuple(map(int,version.split('.'))),f))
for version,f in sorted(candidates)[:-2]:
    if total < 970_000_000:
        break
    if version >= tuple(map(int,old.split('.'))) or sha(f)[:16] != f.stem.split('-')[-1]:
        continue
    total -= f.stat().st_size
    print('Pruned superseded OTA artifact', f.name)
    f.unlink()
assert total < 990_000_000, 'Pages site exceeds safe size'
checks = {k:sha(web/k) for k in guards+[path]}
assert {k for k in guards if before[k] != checks[k]} == {'index.html',manifest,'assets/release.json','casino/index.html'}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified FIVE-O 501 + Android OTA',new,'size',size,'sha256',checksum)

