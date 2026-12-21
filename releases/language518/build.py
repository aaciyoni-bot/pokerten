"""Build language selection for web 518 and Android OTA 0.478.55 from verified 517."""
from pathlib import Path
from hashlib import sha256
import json, re, shutil, subprocess, zipfile
from rummy_patch import patch_rummy

if not __debug__: raise RuntimeError('Run with assertions enabled')
qa = Path(__file__).resolve().parent
web,native=Path('site'),Path('native')
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
release='assets/release.json'
native_js='assets/js/native-update.js'
old,new='0.478.54','0.478.55'
prior_info=json.loads((qa/'prior.json').read_text())
oldzip=prior_info['manifest']['checksum']
before={k:v for k,v in prior_info['checks'].items() if not k.endswith('.zip') and 'rummy516-' not in k}
oldclient=next(k for k in before if 'rummy517-' in k)
plan=json.loads((qa/'plan.json').read_text())
words=json.loads((qa/'messages.json').read_text())
assert len(words)>=650
for key,values in words.items():
    assert len(values)==5 and all(isinstance(v,str) and v.strip() for v in values),key
    for value in [key,*values]:
        assert not re.search(r'\b(?:bots?|god|cpu|robot|бот(?:ы|ов)?|בוט(?:ים)?)\b|🤖|</?script',value,re.I),value
notice='Computer-controlled players may also take part at some tables in the international game.'
assert words[notice][1]=='בחלק מהשולחנות במשחק הבינלאומי עשויים להשתתף גם שחקנים ממוחשבים'
terms='All WORLD chips are virtual and have no monetary value.'
hint=next(k for k in words if k.startswith('Playing now counts'))
js=(qa/'language.js').read_text().replace('__PT_MESSAGES__',json.dumps(words,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c'))
css=(qa/'language.css').read_text()
assert '</script' not in js.lower() and '</style' not in css.lower()

def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}
def replace(s,a,b,n=1):
    assert s.count(a)==n, (s.count(a),n,a[:92])
    return s.replace(a,b)
def check_js(js,kind='commonjs'):
    subprocess.run(['node','--input-type='+kind,'--check','-'],input=js.encode(),check=True)
def check_scripts(s):
    count=0
    for attr,body in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>',s,re.I|re.S):
        if not body.strip() or 'application/json' in attr:continue
        check_js(body,'module' if 'module' in attr else 'commonjs')
        count+=1
    return count

def localized(raw,filename):
    # UTF-8 offsets selected at UI-only literal nodes by plan.cjs, bound to source digests.
    info=plan[filename]
    assert sha256(raw).hexdigest()==info['sha256'],filename
    out=[];pos=0
    for left,right in info['nodes']:
        lit=raw[left:right]
        assert pos<=left<right and lit[:1] in (b"'",b'"') and lit[:1]==lit[-1:]
        out.extend([raw[pos:left], b'ptL518.t(', lit,b')'])
        pos=right
    out.append(raw[pos:])
    return b''.join(out).decode()

def components(s):
    # The preference lives in local storage. Re-render without remounting any screen.
    s=re.sub(r'<script>\(function clearLanguagePreference\(\).*?</script>',lambda _:'<script>'+js+'</script>',s,count=1,flags=re.S)
    assert 'clearLanguagePreference' not in s and 'window.ptL518 =' in s
    s=replace(s,'</head>','<style id="languages-518">'+css+'</style>\n</head>')
    for name in ['App','WorldRewards477','WorldPlay','ProfileView','AuthView','ClubsView','ReferenceLobbyHeader']:
        p=s.index('function '+name+'(')
        i=s.index('{',s.index(')',p))+1
        assert i-p<450 and '=>' not in s[p:i],name
        s=s[:i]+'\n  ptL518.useLanguage();'+s[i:]
    def put(anchor,place,create='React.createElement'):
        nonlocal s
        s=replace(s,anchor,anchor+create+"(ptL518.Picker,{where:'"+place+"'}),")
    put("h('div', {className:'login-content'},",'login')
    put("h('div',{className:'x-bar',ref:bar},",'world')
    put("React.createElement('div',{className:'pt478-header'},",'clubs')
    put("desktopClubs?React.createElement(React.Fragment,null,",'clubs')
    put("h('details',{className:'reference-lobby-menu'},h('summary',{'aria-label':ptL518.t('Club menu')},icon('fa-bars')),h('div',null,",'menu')
    put('className: "profile-identity glass-panel p-8 rounded-3xl text-center mb-6"\n  },','profile')
    # Only WORLD views call these functions. Retain separate chip terms and next-deal status.
    a=s.index("const worldDisclosure=")
    b=s.index(" function WorldTerms()",a)
    s=s[:a]+"const worldDisclosure=()=>ptL518.t("+json.dumps(notice)+");\n const worldTerms=()=>worldDisclosure()+' '+ptL518.t("+json.dumps(terms)+");\n"+s[b:]
    s=replace(s,"wH('p',null,worldTerms)","wH('p',{dir:'auto'},worldTerms())")
    s=replace(s,"h('p',null,worldDisclosure)","h('p',{dir:'auto'},worldDisclosure())")
    s=replace(s,"h('p',{className:'w18-notice'},worldDisclosure)","h('p',{className:'w18-notice',dir:'auto'},worldDisclosure())")
    s=replace(s,"seat.bots===seat.count&&seat.bots>0?'Computer players are playing here. You join at the next deal.':worldDisclosure","worldDisclosure(),seat.bots===seat.count&&seat.bots>0&&h('span',{style:{display:'block'}},ptL518.t('You join at the next deal.'))")
    # Render dynamic interface labels without translating state keys, user text or player identities.
    for a,b in [
     ("'aria-label':title,className:s?","'aria-label':ptL518.t(title),className:s?"),
     ("h('strong',null,title),h('span',null,s?clock","h('strong',null,ptL518.t(title)),h('span',null,s?clock"),
     ("'aria-label':wLabels[kind]","'aria-label':ptL518.t(wLabels[kind])"),
     ("'data-category':k,'aria-label':n,","'data-category':k,'aria-label':ptL518.t(n),"),
     ("}},h('span',null,n))))),","}},h('span',null,ptL518.t(n)))))),"),
     ("h('i'),label))","h('i'),ptL518.t(label)))"),
     ("changeStack(null)}},k)))","changeStack(null)}},ptL518.t(k))))"),
     ("h('option',{key:k,value:k},v)","h('option',{key:k,value:k},ptL518.t(v))"),
     ('"aria-label":g.label,','"aria-label":ptL518.t(g.label),'),
     ('}, g.label), g.n > 0','}, ptL518.t(g.label)), g.n > 0'),
     ('}, st.label)))','}, ptL518.t(st.label))))'),
     ("title: t.hint || ''","title: ptL518.t(t.hint) || ''"),
     ('}, t.label), React.createElement("p",','}, ptL518.t(t.label)), React.createElement("p",'),
     ("return labels[a.action] +","return ptL518.t(labels[a.action]) +"),
     ("'aria-label':label},icon(name),h('span',null,label)","'aria-label':ptL518.t(label)},icon(name),h('span',null,ptL518.t(label))"),
    ]:
        if a in s:s=s.replace(a,b)
    s=s.replace("},b.label)","},ptL518.t(b.label))")
    s=s.replace('}, b.label)','}, ptL518.t(b.label))')
    s=replace(s,"`v${release} · Check update`","'v'+release+' · '+ptL518.t('Check update')")
    s=replace(s,"`Version ${release}. Check for updates`","'v'+release+'. '+ptL518.t('Check for updates')")
    s=replace(s,"`🔥 ${h10} hands/10m` : 'Waiting'","'🔥 '+h10+' '+ptL518.t('hands/10m') : ptL518.t('Waiting')")
    s=replace(s,"` · 🔥 ${h10} hands/10m`","' · 🔥 '+h10+' '+ptL518.t('hands/10m')")
    s=replace(s,"h('span',null,k),h('b',null,v)","h('span',null,ptL518.t(k)),h('b',null,ptL518.t(v))")
    s=s.replace("new Intl.DisplayNames(['en'],", "new Intl.DisplayNames([ptL518.current()],")
    s=replace(s,"'aria-label':label, className:'col-span-full'","'aria-label':ptL518.t(label), className:'col-span-full'")
    s=replace(s,"className:'text-xs font-bold text-slate-300 mb-2'},label)","className:'text-xs font-bold text-slate-300 mb-2'},ptL518.t(label))")
    s=replace(s,"className:'poker-menu-label'}, label)","className:'poker-menu-label'}, ptL518.t(label))")
    s=replace(s,"displayCountry=new Intl.DisplayNames([ptL518.current()],{type:'region'});","displayCountry={of:(code)=>regionNames518[ptL518.current()].of(code)};\nconst regionNames518=Object.fromEntries(['en','es','he','ru','ar','fr'].map(lang=>[lang,new Intl.DisplayNames([lang],{type:'region'})]));")
    s=replace(s,"const nationList=Object.keys(publicFlags).sort((a,b)=>displayCountry.of(a).localeCompare(displayCountry.of(b)));","const nationList=Object.keys(publicFlags);")
    s=replace(s,"...nationList.map(k=>h('option'","...nationList.slice().sort((a,b)=>displayCountry.of(a).localeCompare(displayCountry.of(b),ptL518.current())).map(k=>h('option'")
    s=replace(s,"...ptMove506(fn,durakPress506(label,selected))},label);","...ptMove506(fn,durakPress506(label,selected))},ptL518.t(label));")
    s=replace(s,"`RAISE ${formatShort(raiseAmt)}`","ptL518.t('RAISE ') + formatShort(raiseAmt)",2)
    # Keep layout hooks stable after localizing the accessible name.
    for label in ['Table menu','Refresh balance']:
        s=s.replace('[aria-label="'+label+'"]',':is([aria-label="'+label+'"],[data-pt-control="'+label+'"])')
        s=re.sub(r"""(['"]aria-label['"]\s*:\s*ptL518.t\(['"]"""+label+r"""['"]\))""",r"""\1,'data-pt-control':'"""+label+"'",s)
    s=replace(s,"if(live())present(content)","""if(live())present(content.replace('<html lang="en">','<html lang="'+ptL518.current()+'">'))""")
    assert s.count('ptL518.Picker')==6 and s.count('ptL518.useLanguage()')==7
    assert 'Tables may include computer-controlled players' not in s and 'Computer players are playing here.' not in s
    return s

def patch(root,is_web,client,html):
    files=snapshot(root)
    f=root/'index.html'
    src=f.read_bytes()
    original=src.decode()
    s=localized(src,'index.html' if is_web else 'android.html')
    s=components(s)
    assert sha(root/oldclient)==before[oldclient]
    s=replace(s,oldclient,client)
    s=replace(s,before[oldclient],sha256(html).hexdigest())
    (root/client).write_bytes(html)
    added={client}
    for name in plan:
        if not name.startswith('assets/js/') or name not in s:continue
        p=root/name
        script=localized(p.read_bytes(),name)
        if name.endswith('poker-unions.js'):
            script,n=re.subn(r"  const countsHint='Total players includes [^\n]+;",lambda _:'  const countsHint=()=>ptL518.t('+json.dumps(hint)+');',script)
            assert n==1
            script=script.replace('title:countsHint}', 'title:countsHint()}').replace('null,countsHint)','null,countsHint())')
            assert 'computer-controlled' not in script and script.count('countsHint()')==2
        check_js(script)
        newname=name[:-3]+'-l518.js'
        (root/newname).write_bytes(script.encode())
        added.add(newname)
        s,n=re.subn(re.escape(name)+r'(?:\?v=[^"\']+)?',newname,s)
        assert n==1,(name,n)
    assert len(added)==5,added
    if is_web:
        s=replace(s,'name="app-version" content="517"','name="app-version" content="518"')
        s=replace(s,'app-update.js?v=517','app-update.js?v=518')
        (root/release).write_text(replace((root/release).read_text(),'"version": 517','"version": 518'))
    else:
        p=root/native_js
        p.write_bytes(replace(p.read_bytes(),old.encode(),new.encode()))
        check_js(p.read_text())
        assert json.loads((root/release).read_text())['version']==478
    for k in ['isGodUser(', 'pt516ManageSeats(', 'canSeeAutomation===true','function ptMove506(', 'scope,act,requestId:requestId()', 'sandbox:\'allow-scripts\'','function OfcNext509(', 'function WorldGallery501(', 'poker-runtime.js?v=6f495e0dd6ff','poker-range-model.js?v=c603ddfa57ca','<script','</script>']:
        assert s.count(k)==original.count(k)>0,k
    assert check_scripts(s)==8
    f.write_bytes(s.encode())
    after=snapshot(root)
    assert set(after)==set(files)|added
    assert {k for k in files if after[k]!=files[k]}=={'index.html',release if is_web else native_js}
    assert sha(f)==('a2598d426f8b9573f5e0622eddb62d3b6b0732f5558c4de5f272faf3abdff01c' if is_web else '2a5d3182256ba496deaac68531ddd6d113ad4f0e2f6446e69524efe7eccbaecf'), 'Client differs from tested build'
    print('Verified',root,sha(f),len(words),'interface keys',flush=True)
    return added

def rummy():
    raw=(web/oldclient).read_bytes()
    assert sha256(raw).hexdigest()==before[oldclient]
    source=patch_rummy(raw.decode())
    assert "connect-src 'none'" in source and 'Tables may include computer-controlled players.' not in source
    assert words[notice][1] in source and check_scripts(source)>0
    html=source.encode()
    return 'assets/rummy518-'+sha256(html).hexdigest()[:16]+'.txt',html
for k, expected in before.items():
    assert sha(web/k) == expected, k
m = json.loads((web/manifest).read_text())
assert (m['version'], m['runtime'], m['minNativeBuild'], m['maxNativeBuild']) == (old, 'android-13', 13, 16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert m['size'] == prior.stat().st_size == 30228777 and sha(prior) == m['checksum'] == oldzip
native.mkdir()
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names))
    assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
    z.extractall(native)

client,html=rummy()
added=patch(web, True,client,html)
native_added=patch(native,False,client,html)
# The two runtimes ship separate sign-in scripts. Only web uses the desktop guest picker.
assert added-native_added=={'assets/js/poker-auth-481-l518.js'}
assert native_added-added=={'assets/js/poker-auth-l518.js'}
for key in added & native_added:
    assert sha(web/key)==sha(native/key),key
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,21,0,0,0)), file.read_bytes(),
                       compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
size = out.stat().st_size
assert 0 < size < 50_000_000
with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as source:
    assert z.testzip() is None
    previous = {k for k in names if not k.endswith('/')}
    assert set(z.namelist()) == previous | native_added and z.read(client)==html
    assert {k for k in previous if z.read(k) != source.read(k)} == {'index.html', native_js}
checksum = sha(out)
path = channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out, web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')

# Follow the established Pages retention rule. Never remove a current or recent bundle.
total = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
candidates = []
for f in (web/channel).glob('0.*.zip'):
    if f in [prior,web/path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):
        continue
    candidates.append((tuple(map(int,f.name.split('-')[0].split('.'))),f))
for version,f in sorted(candidates)[:-2]:
    if total < 970_000_000:
        break
    if version >= tuple(map(int,old.split('.'))) or sha(f)[:16] != f.stem.split('-')[-1]:
        continue
    total -= f.stat().st_size
    print('Pruned superseded OTA artifact', f.name)
    f.unlink()
assert total < 990_000_000, 'Pages site exceeds safe size'
checks = {k:sha(web/k) for k in [*before,path,*sorted(added)]}
assert {k for k in before if before[k]!=checks[k]}=={'index.html',release,manifest}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified web 518 + Android OTA',new,'size',size,'sha256',checksum)
