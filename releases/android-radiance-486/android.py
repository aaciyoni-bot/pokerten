from pathlib import Path
import hashlib,shutil,zipfile,json,re
from transform import update
web=Path('../../site')
p=Path('../site')
p.mkdir()
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
guard=['index.html','assets/release.json','sw.js',manifest,'radiance485.css']
before={k:sha(web/k) for k in guard}
m=json.loads((web/manifest).read_text())
old='0.478.24'
newversion='0.478.25'
assert m['version']==old and m['runtime']=='android-13' and (m['minNativeBuild'],m['maxNativeBuild'])==(13,16)
assert json.loads((web/'assets/release.json').read_text())['version']==485
previous=web/channel/(old+'-'+m['checksum'][:16]+'.zip')
assert sha(previous)==m['checksum'] and previous.stat().st_size==m['size']
with zipfile.ZipFile(previous) as z:
 names=z.namelist()
 assert len(names)==len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
 z.extractall(p)
assert json.loads((p/'assets/release.json').read_text())['version']==478
u=p/'assets/js/native-update.js'
assert u.read_text().count(old)==1
u.write_text(u.read_text().replace(old,newversion))
shutil.copyfile(p/'index.html','before.html')
for f in (web/'assets/avatars').glob('av-pt???-??.webp'):shutil.copyfile(f,p/'assets/avatars'/f.name)
groups={'Portraits':[771,780,787,793],'Dealers':[777],'Wildlife':[773,785],'Fantasy':[788]}
dest=p/'assets/avatars'
dest.mkdir(exist_ok=True,parents=True)
styles=[];sets={}
for name,ids in groups.items():
 key=name.lower()
 styles.append(dict(id=key,label=name))
 sets[key]=[]
 for n in ids:
  for i in range(16):
   slug=f'pt{n}-{i:02d}'
   assert (dest/f'av-{slug}.webp').stat().st_size>900
   sets[key].append('av3d::'+slug)
assert len({hashlib.sha256(x.read_bytes()).digest() for x in dest.glob('av-pt???-??.webp')})==128
s=update((p/'index.html').read_text(),p)
def replace(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
replace("const AVATAR_STYLES = [{","const AVATAR_STYLES = [..."+json.dumps(styles)+",{")
replace("const EMOJI_SETS = {","const EMOJI_SETS = {..."+json.dumps(sets)+",")
replace("const [avStyle, setAvStyle] = useState('av3d');","const [avStyle, setAvStyle] = useState(()=>AVATAR_STYLES.find(st=>EMOJI_SETS[st.id]?.includes(user.avatarSeed))?.id || 'portraits');")
replace('onClick: () => setAvStyle(st.id),','onClick: () => setAvStyle(st.id), "aria-pressed": avStyle === st.id,')
replace('className: "profile-avatar-grid ','key:avStyle, className: "profile-avatar-grid ')
replace("avatarSeed:p.me?profile?.avatarSeed:'world-seat-'+p.index","avatarSeed:p.me?profile?.avatarSeed:(p.avatarSeed||'world-seat-'+p.index)")
(p/'index.html').write_text(s)
shutil.copyfile(web/'radiance485.css',p/'radiance485.css')
for name in ['index.html','casino/index.html','casino/world483.html','casino/table.html','privacy.html','delete-account.html','update.html','he.html','backoffice.html']:
 f=p/name
 if not f.exists() and name not in ['index.html','casino/world483.html']:continue
 cls='pt-review' if name=='index.html' or name.startswith('casino/') else 'pt-review pt-info'
 css=('../' if name.startswith('casino/') else '')+'radiance485.css'
 new=re.sub(r'<html\b([^>]*)>',lambda m:'<html'+(m[1].replace('class="','class="'+cls+' ') if 'class="' in m[1] else m[1]+' class="'+cls+'"')+'>',f.read_text(),count=1).replace('</head>',f'<link rel="stylesheet" href="{css}"></head>',1)
 assert 'radiance485.css' in new and 'pt-review' in new,name
 f.write_text(new)
assert sha(p/'genre.webp')==sha(web/'genre.webp')
files={str(f.relative_to(p)) for f in p.rglob('*') if f.is_file()}
out=Path('update.zip')
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for k in sorted(files):z.write(p/k,k)
size=out.stat().st_size
print('Size',size,'files',len(files))
assert size<50_000_000
with zipfile.ZipFile(out) as z,zipfile.ZipFile(previous) as src:
 assert z.testzip() is None and set(z.namelist())==files
 for k in names:
  if k.endswith('/'):continue
  if z.read(k)!=src.read(k):
   print('Changed',k)
   assert k in ['index.html','casino/index.html','casino/world483.html','casino/table.html','privacy.html','delete-account.html','update.html','he.html','backoffice.html','assets/js/native-update.js']
 assert len(files-set(names))==130
 assert newversion.encode() in z.read('assets/js/native-update.js')
 shutil.rmtree(p)
 z.extractall(p)
checksum=sha(out)
path=channel+newversion+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out,web/path)
m.update(version=newversion,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
checks={k:sha(web/k) for k in guard+[path]}
assert all(before[k]==checks[k] for k in guard if k!=manifest)
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks)))
