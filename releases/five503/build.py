"""Build web 503 and Android OTA 0.478.40 from the verified 502 release."""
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
old, new = '0.478.39', '0.478.40'
oldzip = 'dc00d07d71f09b389335862559c2e124f403468de50f613f1383830a7be6f259'
report_js = 'assets/js/clubculation-498.js'
native_js = 'assets/js/native-update.js'
settlement = 'assets/js/poker-settlement-ui.js'
table_js = 'assets/js/poker-union-tables.js'
union_js = 'assets/js/poker-unions.js'
web_index = 'ebfb9409d04a5f56d99db98c23c1fd19ebdda82927b95e4e8126f2e651ad9d72'
app_index = '7fb3051e35aa30ab5da36b64fff337e86e9d8a664a6e4a8a6b5407ad5a804e02'
web_report = '66e7ad33a4f2a597daa7c60137efd7da81dd8e355516e1aa0a5cf50479ef1c1c'
app_report = 'f63fb1e151d979d0bd67494ac3117512243d99ac90ad39eca60cf59beeffdf9a'

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def replace(text, old_text, new_text):
    assert text.count(old_text) == 1, old_text
    return text.replace(old_text, new_text, 1)

def sections(text):
    # The two allowed edits are the existing FIVE-O stylesheet and the player's UI.
    # Compare surrounding bytes, including monitor, wallet and every other game.
    css = '<style id="pt-five-o">'
    js = '// Integrated into the same React tree and account session as WORLD and the club lobby.'
    end_js = '// Ephemeral, read-only admin views. Never route privileged responses through player state.'
    for anchor in (css, js, end_js):
        assert text.count(anchor) == 1, anchor
    prefix, rest = text.split(css)
    style, rest = rest.split('</style>', 1)
    middle, rest = rest.split(js)
    script, suffix = rest.split(end_js)
    assert 'CasinoChipStack' in script, 'FIVE-O must render the shared poker chips'
    assert '</script' not in script.lower() and '<script' not in script.lower()
    return (prefix, middle, suffix), (style, script)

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
    old_html = f.read_bytes().decode('utf-8')
    subprocess.run([sys.executable, '-B', str(patches/'five.py'), str(f.resolve())], check=True)
    s = f.read_bytes().decode('utf-8')
    assert sections(old_html)[0] == sections(s)[0], 'Unexpected edit outside FIVE-O'
    assert all(x in s for x in ['function WorldGallery501(', 'worldWatchReady', 'worldWatchList', 'clubBotVersion', 'autoAt', 'if(timed&&op.current', 'Open quick play'])

    assert "useDurakOpening500" in s and 'const startRef=React.useRef(null)' in s
    for stale in ['Two ready players','Tap Ready','Waiting for another ready player',"move('ready')","button('READY'","'Ready ✓'","'Auto-start from '"]:
        assert stale not in s, stale
    assert "pkFindClubByCode" in s and "PokerUnions.Discovery" not in s
    assert s != old_html
    if is_web:
        s = replace(s, 'name="app-version" content="502"', 'name="app-version" content="503"')
        s = replace(s, 'app-update.js?v=502', 'app-update.js?v=503')
        release = root/'assets/release.json'
        r = json.loads(release.read_text())
        assert r['version'] == 502
        release.write_text(json.dumps({**r, 'version':503}, indent=2)+'\n')
    else:
        p = root/native_js
        assert sha(p) == 'ba68531174ce485c42e0e21f2119c0520040c971cd2653e817f8f3285e27229f'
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
    # Preserve the existing cash, OFC and tablet control paths.
    for start, stop in [
        ('function pokerChipValues(', 'function pokerPayoutPoints('),
        ('function fivePublicViewValid(', 'function PrivateDiscards495('),
        ('<style id="pt-fast-tap">', '</script>'),
        ('function SeatReturnCard(', 'function WorldPlay('),
        ('function actions(){    const minRaiseTo=o.min;', 'function field()'),
        ('function OFCTable(', 'function OFCHandView('),
    ]:
        a = old_html.index(start)
        b = old_html.index(stop, a) + len(stop)
        assert old_html[a:b] in s, start
    assert not any(k in s for k in ('PTFivePreview','Practice CPU','demo.js"></script>','rules.js"></script>'))
    print('Package verified:', 'web' if is_web else 'Android', sha(f), sha(root/report_js))

chip_css = 'assets/css/poker-chip-stacks.css'
casino_files = {'casino/table.html','casino/world483.html','casino/table.js','casino/world483.js'}
guards = ['index.html','assets/release.json','sw.js',manifest,'radiance485.css',settlement,report_js,union_js,table_js,
          'backoffice.html','he.html','update.html',
          'assets/js/clubculation-480.js','assets/design/poker-deck-ivory.webp',
          'casino/index.html',chip_css,'casino/shared.css','casino/style.css',*sorted(casino_files)]
guards += ['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before = {k:sha(web/k) for k in guards}
m = json.loads((web/manifest).read_text())
assert before[manifest] == '227a78910091c6f8853caac496f46b1bfe23b65b1f8459f4445d1b37662c2c35'
assert before['assets/release.json'] == 'd129befb01a5441e3de9f54fceec65cde9a31993fbb0bc7818772bcd66b74836'
assert m['version'] == old and m['runtime'] == 'android-13'
assert (m['minNativeBuild'],m['maxNativeBuild']) == (13,16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['size'] == 27889227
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
assert sections((web/'index.html').read_text())[1] == sections((native/'index.html').read_text())[1], 'Different FIVE-O UI on Android and web'
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    # Fixed timestamps ensure the tested OTA and production OTA have the same hash.
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,18,0,0,0)), file.read_bytes(),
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
print('Verified POKERTEN FIVE-O 503 + Android OTA',new,'size',size,'sha256',checksum)

