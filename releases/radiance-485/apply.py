import json,re,subprocess,shutil,sys,hashlib
from pathlib import Path
from transform import update
here=Path(__file__).resolve().parent
p=Path(sys.argv[1]).resolve()
groups={'Portraits':[771,780,787,793],'Dealers':[777],'Wildlife':[773,785],'Fantasy':[788]}
dest=p/'assets/avatars'
dest.mkdir(exist_ok=True,parents=True)
styles=[];sets={}
for name,ids in groups.items():
 key=name.lower()
 styles.append(dict(id=key,label=name))
 sets[key]=[]
 for n in ids:
  f=here/f'{n}.webp'
  assert subprocess.check_output(['identify','-format','%wx%h',f])==b'1536x1536'
  subprocess.run(['convert',f,'-crop','384x384','+repage','-resize','256x256','-quality','89','-strip',dest/f'av-pt{n}-%02d.webp'],check=True)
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
replace('name="app-version" content="484"','name="app-version" content="485"')
replace('app-update.js?v=484','app-update.js?v=485')
replace("avatarSeed:p.me?profile?.avatarSeed:'world-seat-'+p.index","avatarSeed:p.me?profile?.avatarSeed:(p.avatarSeed||'world-seat-'+p.index)")
(p/'index.html').write_text(s)
(p/'radiance485.css').write_text('\n'.join((here/f).read_text() for f in ['obsidian.css','radiance.css','portraits.css']))
for name in ['index.html','casino/index.html','casino/world483.html','casino/table.html','privacy.html','delete-account.html','update.html','he.html','backoffice.html']:
 f=p/name
 cls='pt-review' if name=='index.html' or name.startswith('casino/') else 'pt-review pt-info'
 css=('../' if name.startswith('casino/') else '')+'radiance485.css'
 new=re.sub(r'<html\b([^>]*)>',lambda m:'<html'+(m[1].replace('class="','class="'+cls+' ') if 'class="' in m[1] else m[1]+' class="'+cls+'"')+'>',f.read_text(),count=1).replace('</head>',f'<link rel="stylesheet" href="{css}"></head>',1)
 assert 'radiance485.css' in new and 'pt-review' in new,name
 f.write_text(new)
