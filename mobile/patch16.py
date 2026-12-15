from pathlib import Path
import zipfile, hashlib, sys
z=Path('live10.zip')
assert hashlib.sha256(z.read_bytes()).hexdigest()=='c363d5840877fc68a28301bdc845233e672fb2cc0b76c5c8816c78dee523a41f'
p=Path(sys.argv[1])
with zipfile.ZipFile(z) as a:
 a.extractall(p)
f=p/'index.html'
s=f.read_text()
assert s.count('<body')==1 and s.count('</head>')==1
guard="""<script>
(function(){
 var opened=false, timer;
 function check(){
  var root=document.getElementById('root');
  var pending=!root||!root.childElementCount||root.querySelector('.pokerten-launch');
  var fallback=document.getElementById('pk-recover');
  if(!pending){
   if(fallback)fallback.remove();
   if(!opened){opened=true;clearInterval(timer)}
   return;
  }
  if(!document.body||fallback||Date.now()-start<12000)return;
  var el=document.createElement('section');
  el.id='pk-recover';el.setAttribute('role','alert');
  el.style.cssText='position:fixed;bottom:9%;left:5%;width:90%;z-index:2147483647;border-radius:16px;color:white;background:#102337;padding:18px;box-sizing:border-box;text-align:center;font:16px/1.5 system-ui';
  el.innerHTML='<strong>POKERTEN</strong><p>Still connecting. Check your connection and try again.</p><button type="button" style="padding:12px 24px;border:0;border-radius:12px;background:#9ce3ff;color:#05172b;font-weight:700">Try again</button>';
  el.querySelector('button').onclick=function(){location.reload()};
  document.body.appendChild(el);
 }
 var start=Date.now();timer=setInterval(check,500);
 window.addEventListener('load',check);
})();
</script>"""
s=s.replace('</head>',guard+'</head>')
f.write_text(s)
css=p/'casino/casino-lobby.css'
assert css.read_text().count('url("floor.webp")')==1
css.write_text(css.read_text().replace('url("floor.webp")','url("entrance-476.webp")'))
