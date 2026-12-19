"""Build web 510 and Android OTA 0.478.47 from the verified 509 release."""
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
old, new = '0.478.46', '0.478.47'
oldzip = 'ec10427dad81a8774298a00e7b820367eb2636c4ed86b25304d9dbbe48a8c458'
report_js = 'assets/js/clubculation-498.js'
native_js = 'assets/js/native-update.js'
settlement = 'assets/js/poker-settlement-ui.js'
table_js = 'assets/js/poker-union-tables.js'
union_js = 'assets/js/poker-unions.js'
web_index = 'e09bb8798a892207049da1173956dea37e6df736f2bdbd648903a5571376327d'
app_index = '43fd62b75ef0710cb8e4ba33eef0343e6f12209edd47d94cf0e51fd01010af38'
web_report = '66e7ad33a4f2a597daa7c60137efd7da81dd8e355516e1aa0a5cf50479ef1c1c'
app_report = 'f63fb1e151d979d0bd67494ac3117512243d99ac90ad39eca60cf59beeffdf9a'

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def replace(text, old_text, new_text):
    assert text.count(old_text) == 1, old_text
    return text.replace(old_text, new_text, 1)

def snapshot(root):
    return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}

def change(root, is_web):
    f = root/'index.html'
    assert sha(f) == (web_index if is_web else app_index)
    assert sha(root/report_js) == (web_report if is_web else app_report)
    assert sha(root/settlement) == 'c8701a3634699125bbed84f601364f638e3d789403b9295b812f59b36eea25f2'
    assert sha(root/union_js) == 'dd2a7bfd592eae1dd9eed6da4ae12747c5d7ab9aac80a047c6d6d1522073630d'
    assert sha(root/table_js) == '5187cf87f4a04493c354bb0c59ad1054d38efbc695cf61a346a59c210c88417a'
    assert sha(root/chip_css) == '4ffde1205eebbc7e8c465546bcc540853d0f1b61433e8672398350b004c3bf08'
    # Exercise the original clock and tray tests against their pinned input.
    baseline = patches/'baseline.cjs'
    if not baseline.exists():
        baseline = patches.parent/'rainbow507'/'check.cjs'
    assert sha(baseline) == 'f78d2663c61e61fa28e594b625305d4ec457ae5bd27db756ebadbf03e09561ce'
    subprocess.run(['node',str(baseline),str(f)],check=True)
    old_html = f.read_bytes().decode('utf-8')
    subprocess.run([sys.executable, '-B', str(patches/'patch.py'), str(f.resolve())], check=True)
    s = f.read_bytes().decode('utf-8')
    assert s.count("className:'ofc-mark508'") == 1
    assert "t.game==='OFC'?'OFC':t.game==='DURAK'" not in s
    assert s.count('function OfcNext509(') == 1 and "godFutureOfc" not in s
    assert "ofc&&privileged&&allowed()&&t.observing===true&&t.privileged===true" in s
    assert "!publicState.players?.[user.uid] && Array.isArray(peek.data.ofcNext)" in s
    for hook in ('ofcScore510(', 'useOfcStacks510('):
        assert s.count(hook) >= 2, hook
    assert old_html != s and s.count('function ptMove506(') == 1
    assert sha(root/'assets/js/poker-viewer-access.js') == '05ac9c53ea831049b32c2e8d57f66f75d3bc00f2799944bd807b8523457104ff'
    assert s.count('<script') == old_html.count('<script') and s.count('</script>') == old_html.count('</script>')
    assert "const turnSpanMs=t.game==='OFC'&&Number.isFinite(t.turnDurationMs)&&t.turnDurationMs>=60000?t.turnDurationMs:25000;" in s
    assert "'--turn-arc':Math.min(360,remaining*360000/turnSpanMs)+'deg'" in s
    assert 'Not confirmed · Tap Confirm again' in s
    assert all(x in s for x in ['function WorldGallery501(', 'worldWatchReady', 'worldWatchList', 'clubBotVersion', 'autoAt', 'if(timed&&op.current', 'Open quick play'])

    assert "useDurakOpening500" in s and 'const startRef=React.useRef(null)' in s
    for stale in ['Two ready players','Tap Ready','Waiting for another ready player',"move('ready')","button('READY'","'Ready ✓'","'Auto-start from '"]:
        assert stale not in s, stale
    assert "pkFindClubByCode" in s and "PokerUnions.Discovery" not in s
    if is_web:
        s = replace(s, 'name="app-version" content="509"', 'name="app-version" content="510"')
        s = replace(s, 'app-update.js?v=509', 'app-update.js?v=510')
        release = root/'assets/release.json'
        r = json.loads(release.read_text())
        assert r['version'] == 509
        release.write_text(json.dumps({**r, 'version':510}, indent=2)+'\n')
    else:
        p = root/native_js
        assert sha(p) == '46ab8de869a5feb0f4916888547bff424ec899e5b3e50181e4f0e5a7644c2436'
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
    for marker in ('function CasinoChipStack(', 'function pokerChipValues(', 'spectateList', "action:'spectate'",
                   'vsBot:true', 'publicOnly:true', 'fivePublicViewValid(', 'fo-watch-toggle', 't.autoAt'):
        assert marker in s, marker
    assert all(x not in s for x in ('FiveChipStacks','ft-piles'))
    assert s.count('function CasinoChipStack(') == s.count('function pokerChipValues(') == 1
    # Check the complete compiled game script without running production services.
    start = s.rindex('<script>',0,s.index('function FiveLobby(')) + len('<script>')
    compiled = s[start:s.index('</script>',start)]
    assert 'function FiveLobby(' in compiled and 'function FiveTable(' in compiled
    subprocess.run(['node','--check','-'],input=compiled,text=True,check=True)
    # Preserve existing cash, chip and access-control paths.
    for start, stop in [
        ('function pokerChipValues(', 'function pokerPayoutPoints('),
        ('<style id="pt-fast-tap">', '</script>'),
        ('function actions(){    const minRaiseTo=o.min;', 'function field()'),
        ('const isGodUser = u =>', 'const isClubOversightUser ='),
        ('function pt497Control(', '// Only the visual marker.'),
    ]:
        a = old_html.index(start)
        b = old_html.index(stop, a) + len(stop)
        assert old_html[a:b] in s, start
    assert not any(k in s for k in ('PTFivePreview','Practice CPU','demo.js"></script>','rules.js"></script>'))
    print('Package verified:', 'web' if is_web else 'Android', sha(f), sha(root/report_js))

chip_css = 'assets/css/poker-chip-stacks.css'
casino_files = {'casino/table.html','casino/world483.html','casino/table.js','casino/world483.js'}
guards = ['index.html','assets/release.json','sw.js',manifest,'radiance485.css',settlement,report_js,union_js,table_js,
          'backoffice.html','he.html','update.html','assets/js/poker-viewer-access.js',
          'assets/js/clubculation-480.js','assets/design/poker-deck-ivory.webp',
          'casino/index.html',chip_css,'casino/shared.css','casino/style.css',*sorted(casino_files)]
guards += ['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before = {k:sha(web/k) for k in guards}
m = json.loads((web/manifest).read_text())
assert before[manifest] == 'fc8e7377da22440ee7037ac5d359e697c84da39a055e0000ebb45cba13b8adc1'
assert before['assets/release.json'] == 'be7ad720a7df03d22a04bc5a691dd1d484e0f24459daec370e3f58e66d21efaa'
assert m['version'] == old and m['runtime'] == 'android-13'
assert (m['minNativeBuild'],m['maxNativeBuild']) == (13,16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['size'] == 27906126
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert sha(prior) == oldzip == m['checksum'] and prior.stat().st_size == m['size']
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts and '\\' not in k for k in names)
    z.extractall(native)
assert json.loads((native/'assets/release.json').read_text())['version'] == 478
all_web = snapshot(web)
change(web, True)
change(native, False)
after_web = snapshot(web)
assert all_web.keys() == after_web.keys()
assert {k for k in all_web if all_web[k] != after_web[k]} == {'index.html', 'assets/release.json'}
app_html=(native/'index.html').read_text()
web_html=(web/'index.html').read_text()
assert app_html.count('ptMove506(') == web_html.count('ptMove506(') > 1
suite = patches/'check.cjs'
if suite.exists():
    for root in (web,native):
        subprocess.run(['node',str(suite),str(root/'index.html')],check=True)
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    # Fixed timestamps ensure the tested OTA and production OTA have the same hash.
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,19,0,0,0)), file.read_bytes(),
                       compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
size = out.stat().st_size
assert size < 50_000_000
with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as src:
    assert z.testzip() is None
    previous = {k for k in names if not k.endswith('/')}
    assert set(z.namelist()) == previous
    assert {k for k in previous if z.read(k) != src.read(k)} == {'index.html', native_js}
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
assert {k for k in guards if before[k] != checks[k]} == {'index.html',manifest,'assets/release.json'}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified POKERTEN OFC row scores and session chips 510 + Android OTA',new,'size',size,'sha256',checksum)
