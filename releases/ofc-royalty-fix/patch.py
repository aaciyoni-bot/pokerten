"""Apply the OFC joker resolution fix to a verified, generated web/OTA index."""
from pathlib import Path
import sys
def apply(s):
    old='      assign\n'
    new='      assign: [...assign]\n'
    assert s.count(old)==1, 'Unexpected OFC board resolver; inspect current release before patching'
    s=s.replace(old,new,1)
    old='  const ev=cards.map((line,k)=>(k?ofcEval5:ofcEval3)(line.map(c=>c.v===0?subs[c.id]:c)));'
    new=('  // A missing joker substitution must never crash showdown or invent a royalty.\n'
         '  if(wild.some(c=>!natural(subs?.[c.id])))return null;\n'+old)
    assert s.count(old)==1, 'Unexpected OFC score display; inspect current release before patching'
    return s.replace(old,new,1)
if __name__=='__main__':
    p=Path(sys.argv[1])
    s=p.read_text()
    p.write_text(apply(s))
