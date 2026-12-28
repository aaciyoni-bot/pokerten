"""Patch both web and Android markup from the verified 538 baseline."""
from pathlib import Path
import sys
def one(s,a,b):
    assert s.count(a)==1,'unexpected client layout'
    return s.replace(a,b,1)
def patch(s):
    s=one(s,"sitOut:!!p.sitOut,label:idle?'':p.label||''","sitOut:!!p.sitOut,sitOutAt:p.sitOut&&Number.isSafeInteger(p.sitOutAt)&&p.sitOutAt>0?p.sitOutAt:null,label:idle?'':p.label||''")
    s=one(s,'}, ptL518.t("Sitting out")), !p.sitOut && p.sitOutNext', '''}, "☕ ", (!tour&&Number.isSafeInteger(p.sitOutAt)&&p.sitOutAt>0)?(()=>{const sec=Math.max(0,Math.min(600,Math.ceil((p.sitOutAt+600000-now)/1000)));return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`})():ptL518.t("Sitting out")), !p.sitOut && p.sitOutNext''')
    s=one(s,"(tableState.tournamentId || p.isBot && (fixedLineup || p.operatorSitOut===true))","(tableState.tournamentId || !Number.isFinite(p.sitOutAt) || p.sitOutAt<=0 || p.isBot && fixedLineup && p.operatorSitOut!==true)")
    return s
if __name__=='__main__':
    p=Path(sys.argv[1]);out=Path(sys.argv[2]);out.write_text(patch(p.read_text()))
