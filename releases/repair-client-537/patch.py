"""Stage same WORLD controls using exact 536 web/native anchors."""
from pathlib import Path
import sys, re, subprocess, hashlib
base=Path(__file__).parent
helper=(base/'roster.js').read_text()
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Unexpected client anchor: '+a[:90])
 return s.replace(a,b,1)
def patch(s):
 if 'function useWorldRoster537(' in s:raise ValueError('Already staged')
 start='function WorldClubFelt({'
 end='// Integrated into the same React tree'
 assert s.count(start)==s.count(end)==1
 a,b=s.index(start),s.index(end)
 block=s[a:b]
 block=once(block,'spectator524,canView524})','spectator524,canView524,rosterPool537,rosterRoom537})')
 block=once(block,'seatIndex:p.index,avatarSeed:id,','seatIndex:p.index,avatarSeed:p.avatarSeed==="av3d::butterfly"?p.avatarSeed:id,')
 block=once(block,"name:p.me?'You':p.automated?p.alias:'Seat '+(p.index+1)","name:p.me?'You':publicName527(p)")
 block=once(block,' if(watching524)return h(\'div\',{',' const roster537=useWorldRoster537({uid,profile,pool:rosterPool537,roomId:rosterRoom537,enabled:!tour&&!paused&&canView524===true&&!closing523?.view,busy});\n if(watching524)return h(\'div\',{')
 block=once(block,"control524||h('bdi',{className:'watch-sub524',dir:'auto'},ptL518.t('Spectating'))),","h('div',{style:{display:'flex',alignItems:'center',gap:4}},control524||h('bdi',{className:'watch-sub524',dir:'auto'},ptL518.t('Spectating')),roster537.toggle)),")
 block=once(block,'warning524,field(),spectator524.dock','warning524,roster537.panel,field(),spectator524.dock')
 block=once(block,"control524||h('strong',null,'WORLD')),warning524,","h('div',{style:{display:'flex',alignItems:'center',gap:4}},control524||h('strong',null,'WORLD'),roster537.toggle)),warning524,roster537.panel,")
 s=s[:a]+helper+block+s[b:]
 s=once(s,'busy,now,id:room.id,seatId:null,paused:false,canView524:', 'busy,now,id:room.id,seatId:null,paused:false,rosterPool537:room.pool,rosterRoom537:room.id,canView524:')
 s=once(s,'seatId:tour?null:state.seat.id,paused,canView524:', 'seatId:tour?null:state.seat.id,paused,rosterPool537:state.seat?.pool,rosterRoom537:state.seat?.table,canView524:')
 return s
if __name__=='__main__':
 for path in sys.argv[1:]:
  p=Path(path);src=p.read_text();out=patch(src)
  for text in re.findall(r'<script\b[^>]*>(.*?)</script\s*>',out,re.S|re.I):
   if 'function useWorldRoster537(' in text:
    subprocess.run(['node','--check','-'],input=text.encode(),check=True,timeout=60);break
  else:raise ValueError('No changed inline script')
  d=hashlib.sha256(p.read_bytes()).hexdigest();p.write_text(out)
  print(p.name,d,hashlib.sha256(p.read_bytes()).hexdigest(),'537 syntax pass')
