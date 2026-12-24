"""Exact, reversible presentation-only patch for the verified 532 release."""
from pathlib import Path
from hashlib import sha256
import re, subprocess, sys
ROOT=Path(__file__).resolve().parent
BASE='44d66d7c1c3bee9dccbf409bde70d14867550ad9611a3eab8a95f4e6964a09f0'
NATIVE='bcf8d9349325cdabc045f4cb8167fceb44d7070175716dc747fbc52723e42bd0'
OLD="""waitlist.length > 0 && React.createElement('span', {className:'poker-menu-wait-count', 'aria-label':'Waitlist: '+waitlist.length}, waitlist.length)"""
NEW="""waitlist.length > 0 && React.createElement('span', {className:'poker-menu-wait-count poker-waitlist-inline-count', role:'status', 'aria-live':'polite', title:'Players waiting for a seat', 'aria-label':'Waitlist: '+waitlist.length}, React.createElement('i',{className:'fa-solid fa-clock-rotate-left','aria-hidden':true}), React.createElement('b',null,waitlist.length))"""
STYLE='<style id="poker-waitlist-inline-535">'+(ROOT/'waitlist.css').read_text()+'</style>'
def exact(s,old,new):
 if s.count(old)!=1:raise ValueError((old[:140],s.count(old)))
 return s.replace(old,new,1)
def build(source):
 digest=sha256(source.encode()).hexdigest()
 assert digest in (BASE,NATIVE),('Unexpected release',digest)
 assert source.count('poker-waitlist-inline-535')==0
 candidate=exact(exact(source,OLD,NEW),'</head>',STYLE+'</head>')
 assert exact(exact(candidate,NEW,OLD),STYLE,'')==source
 # Validate the one changed inline JS block; CSS and markup are the only other changes.
 scripts=lambda s:[(m.group(1),m.group(2)) for m in re.finditer(r'<script\b([^>]*)>(.*?)</script\s*>',s,re.S|re.I)]
 a,b=scripts(source),scripts(candidate);assert len(a)==len(b)
 changes=0
 for (attrs,x),(attrs2,y) in zip(a,b):
  assert attrs==attrs2
  if x!=y:
   changes+=1
   subprocess.run(['node','--input-type='+('module' if 'type="module"' in attrs else 'commonjs'),'--check','-'],input=y.encode(),check=True)
 assert changes==1
 return candidate
if __name__=='__main__':
 src=Path(sys.argv[1]);out=Path(sys.argv[2]);data=src.read_bytes()
 out.write_bytes(build(data.decode()).encode())
 print('Verified reversible presentation-only patch',sha256(out.read_bytes()).hexdigest())
