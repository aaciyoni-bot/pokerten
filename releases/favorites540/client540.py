"""Read persisted per-game favorites rather than the transient player-card state."""
from pathlib import Path
import sys

def patch(s):
    start=s.index('function FavoriteSeat522(')
    end=s.index('\nfunction BotBuyInDialog(',start)
    old=s[start:end]
    assert old.count("probeCharacters522(user,clubId,game)")==1
    new=old.replace(""" const key=JSON.stringify([user.uid,clubId,game,tableId,seat.uid,seat.name,seat.seatIndex,seat.seatStartedAt??null]);""",""" const scope=characterScope522(user,clubId);
 const key=JSON.stringify([scope,user.uid,clubId,game,tableId,seat.uid,seat.name,seat.seatIndex,seat.seatStartedAt??null]);
 const read=async()=>{
  const v=await pokerCommand('pkTableManage',{op:'club-characters',clubId,game,action:'read'});
  if(v?.ok!==true||v.version!==1||v.game!==game||!Array.isArray(v.favorites)||!Number.isSafeInteger(v.revision))throw Error('Favorites not confirmed');
  return v.favorites.some(p=>p?.name===seat.name);
 };""")
    new=new.replace("""   if(allowed())probeCharacters522(user,clubId,game).then(ok=>{
    if(live&&ok&&allowed())set('ready');
   }).catch(()=>{});""","""   if(allowed()&&scope)read().then(saved=>{
    if(live&&allowed()&&scope===characterScope522(user,clubId))set(saved?'done':'ready');
   }).catch(()=>{if(live&&allowed()&&scope===characterScope522(user,clubId))set('error')});""")
    new=new.replace("if(current.current!==key||gate.current||phase==='done'||!allowed())return;","if(current.current!==key||gate.current||phase==='done'||!allowed()||!scope||scope!==characterScope522(user,clubId))return;")
    new=new.replace("""   set('done');
  }catch(e){""","""   if(!await read())throw Error('Favorite was not persisted');
   if(current.current===key&&allowed()&&scope===characterScope522(user,clubId))set('done');
  }catch(e){""")
    new=new.replace("if(phase==='hidden'||!allowed()||current.current!==key)return null;","if(phase==='hidden'||!allowed()||!scope||scope!==characterScope522(user,clubId)||current.current!==key)return null;")
    assert old!=new and "probeCharacters522(user,clubId,game)" not in new
    return s[:start]+new+s[end:]

if __name__=='__main__':
    src,dst=map(Path,sys.argv[1:]);dst.write_text(patch(src.read_text()))
