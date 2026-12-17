"""Reserve the last second before the WORLD FIVE-O start deadline for its own request."""
from pathlib import Path
import sys

OLD = """  const interval=setInterval(poll,wait);
  const alarm=table&&setTimeout(poll,Math.max(80,wakeAt(table)-Date.now()-(latest.current?.offset||0)+80));"""
NEW = """  // A 19.8s background poll can crowd out the scheduled start on mobile.
  const timed=world&&table?.phase==='waiting'&&Number.isSafeInteger(table.autoAt);
  const due=table&&wakeAt(table)-(latest.current?.offset||0);
  const interval=setInterval(()=>{
   if(timed&&Math.abs(due-Date.now())<1100)return;
   poll();
  },wait);
  let retries=0;
  const start=()=>{
   if(document.hidden)return;
   if(timed&&op.current&&!op.current.write&&retries++<15){alarm=setTimeout(start,100);return}
   poll();
  };
  let alarm=table&&setTimeout(start,Math.max(80,due-Date.now()+80));"""

def patch(text):
    if text.count(NEW)==1:return text
    if text.count(OLD)!=1 or 'const wakeAt=t=>world' not in text:
        raise ValueError('Apply options.py first on a supported FIVE-O build')
    return text.replace(OLD,NEW)

if __name__=='__main__':
    if not sys.argv[1:]:raise SystemExit('Pass assembled index.html paths after options.py')
    updates=[]
    for path in map(Path,sys.argv[1:]):
        original=path.read_bytes()
        updated=patch(original.decode('utf8')).encode('utf8')
        updates.append((path,original,updated))
    for path,original,updated in updates:
        if original!=path.read_bytes():raise RuntimeError('Concurrent changes: '+str(path))
        if original!=updated:path.write_bytes(updated)
        print(path,'FIVE-O start timing ready')
