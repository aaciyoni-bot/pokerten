"""Bind a FIVE-O placement to the turn visible at press time, in both lobbies."""


def transform(s):
    def replace_once(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError(f"Unexpected FIVE-O source around {old!r}")
        s = s.replace(old, new, 1)

    lobby = "function FiveLobby({scope,uid,blocked=false,paused=false,onWallet}){"
    replace_once(lobby, """function fiveMoveKey506(t,col){
 return JSON.stringify(['fiveO',t.scope,t.id,t.match,t.round,t.row,t.seat,t.turn,t.version,t.draw,col]);
}
""" + lobby)
    # A poll can update latest.current before React commits a new button.
    current = """  const current=latest.current;
  if(action==='join'&&!world&&roomBlocked)return;"""
    replace_once(current, """  const current=latest.current;
  if(action==='place'){
   const t=current?.table, col=extra.column;
   if(!t||!table||t.phase!=='play'||t.turn!==t.seat||!t.legal?.includes(col)||
      (t.deadline&&Date.now()+current.offset>=t.deadline)||fiveMoveKey506(t,col)!==fiveMoveKey506(table,col))return;
  }
  if(action==='join'&&!world&&roomBlocked)return;""")
    replace_once("   disabled:!can,onClick:()=>can&&act('place',{column:col})},",
                 "   disabled:!can,...(can?ptMove506(()=>act('place',{column:col}),fiveMoveKey506(t,col)):null)},")
    return s
