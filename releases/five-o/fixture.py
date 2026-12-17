# Build only the synthetic offline page from an assembled client. No credentials, network or Firebase.
from pathlib import Path
import sys,re,shutil
here=Path(__file__).resolve().parent
src=Path(sys.argv[1]); fixtures=Path(sys.argv[2])
s=(src/'index.html').read_text()
code=s[s.index('const pokerCommand='):s.index('const root = ReactDOM.createRoot')]
head=s.split('</head>')[0]
head+="".join(re.findall('<link rel="stylesheet" href="assets/[^"]+">',s.split("</head>")[1].split("const pokerCommand=")[0]))
head=re.sub(r'<script(?! id="pt-fast-tap-input")\b[^>]*>.*?</script>','',head,flags=re.S)
head=re.sub('<link[^>]*https:[^>]*>','',head)
scripts=''.join('<script src="'+k+'"></script>' for k in re.findall('<script src="(assets/js/[^"]+)"',s) if not 'update' in k)
head=head.replace('<head>','<head><link rel="stylesheet" href="vendor/tailwind.css"><link rel="stylesheet" href="vendor/fontawesome/css/all.min.css">')
body="""</head><body class="bg-slate-950 h-full w-full poker-theme"><div id="root" class="h-full w-full"></div>
<script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script><script src="mock.js"></script>"""
for name in ['rules.js','demo.js']:shutil.copyfile(here/name,src/name)
shutil.copyfile(fixtures/'mock.js',src/'mock.js')
review=(fixtures/'review.js').read_text().replace("case 'lobby':case 'ofc'","case 'lobby':case 'fiveo':case 'ofc'")
(src/'review.js').write_text(review)
code=code.replace("const [filter,setFilter]=React.useState('All')","const [filter,setFilter]=React.useState('FIVEO')")
code=code.replace('Heads up · ','Practice · ').replace('You pay only when both players join.','Offline practice against the computer.')
(src/'review.html').write_text(head+body+scripts+'<script src="rules.js"></script><script src="demo.js"></script><script>'+code+'</script><script src="review.js"></script></body></html>')
