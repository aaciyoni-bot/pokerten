"""Package the card rooms on top of the verified 497 FIVE-O Pages/Android pair."""
from pathlib import Path
import hashlib, json, re, shutil, zipfile
from patch import patch as card_rooms
from accounts.columns import patch as columns

web = Path('../../site')
native = Path('../site')
native.mkdir()
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
old, new = '0.478.34', '0.478.35'
oldzip = '4e53611346cf208ed950965fec2da1895627e9014ae43382b0a53f1ba0dc789c'
report_js = 'assets/js/clubculation-498.js'
native_js = 'assets/js/native-update.js'
settlement = 'assets/js/poker-settlement-ui.js'
settlement_hash = 'c8701a3634699125bbed84f601364f638e3d789403b9295b812f59b36eea25f2'
web_report_hash = 'ef99728615dcef000a732aa5eb4cad0888807ea66061ad3787daf892c4449b8f'
app_report_hash = '19b68c0fabe6d2e7b2f9cc610a645043e847d8c554298b1c26e56c3bd0bfae89'

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def replace(text, old_text, new_text):
    assert text.count(old_text) == 1, old_text
    return text.replace(old_text, new_text, 1)

def change(root, is_web):
    f = root/'index.html'
    old_html = f.read_text()
    assert 'pt-fast-tap-input' in old_html and 'world-clubs493' in old_html
    assert not (root/report_js).exists()
    source = 'assets/js/clubculation-480.js' if is_web else 'assets/js/clubculation-names-47823.js'
    assert old_html.count(source) == 1
    source_digest = sha(root/source)
    assert source_digest == (web_report_hash if is_web else app_report_hash)
    assert sha(root/settlement) == settlement_hash
    s = card_rooms(old_html)
    if is_web:
        s = replace(s, 'name="app-version" content="497"', 'name="app-version" content="498"')
        s = replace(s, 'app-update.js?v=497', 'app-update.js?v=498')
        release = root/'assets/release.json'
        r = json.loads(release.read_text())
        assert r['version'] == 497
        release.write_text(json.dumps({**r, 'version':498}, indent=2)+'\n')
    else:
        p = root/native_js
        p.write_text(replace(p.read_text(), old, new))
    f.write_text(s)
    result = columns(root, is_web)
    assert result == {'index.html', report_js}, result
    s = f.read_text()
    assert source not in s and sha(root/source) == source_digest
    assert s.count(report_js) == 1 and (root/report_js).is_file()
    assert sha(root/settlement) == settlement_hash
    for name in (settlement,report_js):
        assert s.count(f'src="{name}?v={sha(root/name)[:12]}"') == 1, name
    assert 'fiveOResult' in (root/report_js).read_text()
    # Keep 497 FIVE-O artwork, game, observer and both lobby entry points intact.
    five_style = old_html.index('<style id="pt-five-o">')
    five_code = old_html.index('// Integrated into the same React tree and account session as WORLD')
    assert old_html[five_style:old_html.index('</style>',five_style)+8] in s
    assert old_html[five_code:old_html.index('function WorldCardRoom491(',five_code)] in s
    for entry in ["['OFC','Chinese Poker'],['FIVEO','FIVE-O'],['DURAK','Durak']",
                  "tab === 'fiveo' && React.createElement(FiveLobby", "h(FiveLobby,{key:'world-'+uid",
                  'function FiveMonitor(', "fx('fiveOAdmin'", "fx('fiveO'", 'window.ptFiveBack']:
        assert entry in s, entry
    assert not any(k in s for k in ('PTFivePreview','Practice CPU','demo.js"></script>','rules.js"></script>'))
    # Protect both 496 interactions, which are injected adjacent to the card-room function.
    resume = old_html[old_html.index('function SeatReturnCard('):old_html.index('function WorldPlay(')]
    fast = old_html[old_html.index('<style id="pt-fast-tap">'):old_html.index('</script>',old_html.index('id="pt-fast-tap-input"'))]
    assert 'function worldSeatReturn(' in resume and resume in s and fast in s
    for marker in ['world-clubs493','world-scratch492','world-rewards490','WorldCardRoom491',
                   'worldFeatures','PrivateDiscards495','data-ofc-stage','pt495-drag','Rainbow495']:
        assert marker in s, marker
    print('Package verified:', 'web' if is_web else 'Android', sha(f), sha(root/report_js))

guards = ['index.html','assets/release.json','sw.js',manifest,'radiance485.css',settlement,
          'backoffice.html','he.html','update.html',
          'assets/js/clubculation-480.js','assets/design/poker-deck-ivory.webp',
          'casino/index.html','casino/world483.html','casino/table.html']
guards += ['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before = {k:sha(web/k) for k in guards}
m = json.loads((web/manifest).read_text())
assert m['version'] == old and m['runtime'] == 'android-13'
assert (m['minNativeBuild'],m['maxNativeBuild']) == (13,16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert sha(prior) == oldzip == m['checksum'] and prior.stat().st_size == m['size']
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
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
    assert set(z.namelist()) == previous | {report_js}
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
    if sha(f)[:16] != f.stem.split('-')[-1]:
        continue
    total -= f.stat().st_size
    print('Pruned superseded OTA artifact', f.name)
    f.unlink()
assert total < 990_000_000, 'Pages site exceeds safe size'
checks = {k:sha(web/k) for k in guards+[path,report_js]}
assert {k for k in guards if before[k] != checks[k]} == {'index.html',manifest,'assets/release.json'}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m)))
print('Verified card rooms 498 + Android OTA',new,'size',size,'sha256',checksum)
