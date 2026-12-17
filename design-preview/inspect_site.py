from pathlib import Path
import re,collections
p=Path('../site')
s=(p/'index.html').read_text()
assert 'pt-wide484' in s
Path('out').mkdir(exist_ok=True)
def find(src):
 return sorted(set(x for c in re.findall(r'className\s*[:=]\s*["\x27`]+([\w -]+)',src) for x in c.split() if '-' in x and not x.startswith(('text-','bg-','border-','grid-','flex-','font-','items-','rounded-','gap-','max-','min-','w-','h-','py-','px-','mt-','mb-','p-','z-','fa-','justify-','space-'))))
for f in [p/'index.html',*p.glob('assets/js/*.js')]:
 classes=find(f.read_text(errors='ignore'))
 if classes:print('CLS',f.name,' '.join(classes)[:12000])
print('FILES',' '.join(x.name for x in p.glob('assets/js/*.js')))
for pat in ['*logo*','*reward*','*gift*','*scratch*','*wheel*','*world*','*lobby*','*dealer*','*felt*','*avatar*','*table*']:
 print('IMG',pat,' '.join(str(x.relative_to(p)) for x in p.rglob(pat) if x.suffix in ['.png','.webp','.jpg','.svg'])[:900])
print('FUN',' '.join(re.findall(r'^function (\w+)',s,re.M))[:5200])
Path('out/map.txt').write_text('\n'.join(find(s)))
import shutil,zipfile
for f in p.rglob('*'):
 if f.is_file() and not str(f.relative_to(p)).startswith('mobile-updates/'):
  dest=Path('out')/f.relative_to(p)
  if f.suffix in ('.html','.js','.css') or (f.suffix in ('.webp','.jpg','.png','.svg') and re.search('world|design|brand|casino/|clubs|profile|club-art',str(f)) and f.stat().st_size<520000):
   dest.parent.mkdir(exist_ok=True,parents=True)
   shutil.copyfile(f,dest)
Path('out/files.txt').write_text('\n'.join(str(f.relative_to(p)) for f in p.rglob('*') if f.suffix in ['.webp','.jpg','.png','.svg']))
