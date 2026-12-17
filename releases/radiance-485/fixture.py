from pathlib import Path
import re,json,zipfile,shutil
p=Path('../site')
s=(p/'index.html').read_text()
assert 'pt-wide484' in s
m=p/'mobile-updates/android-13/latest.json'
with zipfile.ZipFile(m.parent/json.loads(m.read_text())['url'].split('/')[-1]) as z:
 for k in z.namelist():
  if k.startswith('vendor/') and '..' not in Path(k).parts:z.extract(k,p)
print('vendor',list(x.name for x in (p/'vendor').iterdir()))
s=(p/'index.html').read_text()
code=s[s.index('const pokerCommand='):s.index('const root = ReactDOM.createRoot')]
head=s.split('</head>')[0]
head+="".join(re.findall('<link rel="stylesheet" href="assets/[^"]+">',s.split("</head>")[1].split("const pokerCommand=")[0]))
head=re.sub('<script\\b[^>]*>.*?</script>','',head,flags=re.S)
head=re.sub('<link[^>]*https:[^>]*>','',head)
scripts=''.join('<script src="'+k+'"></script>' for k in re.findall('<script src="(assets/js/[^"]+)"',s) if not re.search('update|sound',k))
head=head.replace('<head>','<head><link rel="stylesheet" href="vendor/tailwind.css"><link rel="stylesheet" href="vendor/fontawesome/css/all.min.css">')
body="""</head><body class="bg-slate-950 h-full w-full poker-theme"><div id="root" class="h-full w-full"></div>
<script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script><script src="mock.js"></script>"""
for name in ['mock.js','review.js']:shutil.copyfile(name,p/name)
(p/'review.html').write_text(head+body+scripts+'<script>'+code+'</script><script src="review.js"></script></body></html>')
