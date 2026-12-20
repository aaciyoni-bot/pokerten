"""Source-guarded Rummy 514 to 515 interface changes."""
from pathlib import Path
def assemble(source,client,digest):
    base=source
    changes=[]
    def one(old,new):
        nonlocal source
        if source.count(old)!=1 or old==new:
            raise RuntimeError('Unrecognized 514 source at '+old[:55])
        source=source.replace(old,new,1)
        changes.append((new,old))
    here=Path(__file__).resolve().parent
    js=(here/'launcher.js').read_text().replace('RUMMY_ASSET_PATH',client).replace('RUMMY_ASSET_DIGEST',digest)
    css=(here/'launcher.css').read_text()
    one('</head>','<style id="pt-rummy515">\n'+css+'</style>\n</head>')
    start=source.index('// POKERTEN Rummy 514.')
    end=source.index('// End of POKERTEN Rummy 514.',start)+len('// End of POKERTEN Rummy 514.')
    one(source[start:end],js.rstrip())
    one("k==='RUMMY'?h(Rummy514,{key:JSON.stringify([k,uid]),uid,scope:'world',paused,onReturn:()=>refresh(true)}):",
        """k==='RUMMY'?h(Rummy515,{key:JSON.stringify([k,uid]),uid,scope:'world',paused,selected:mode==='lobby'&&filter==='RUMMY',
    onPick:()=>{setFilter('RUMMY');expand(null);changeStack(null);if(mode!=='lobby')openTab('lobby')}}):""")
    one("mode==='lobby'&&['OFC','DURAK','FIVEO'].includes(filter)?filter:mode",
        "mode==='lobby'&&['OFC','DURAK','FIVEO','RUMMY'].includes(filter)?filter:mode")
    one("!paused&&mode==='lobby'&&state.worldFeatures?.liveRooms===1&&isGodUser(profile)&&h(WorldBotTables510,",
        "!paused&&mode==='lobby'&&filter!=='RUMMY'&&state.worldFeatures?.liveRooms===1&&isGodUser(profile)&&h(WorldBotTables510,")
    one("mode==='lobby'&&filter!=='FIVEO'&&(!['DURAK','OFC'].includes(filter)",
        "mode==='lobby'&&filter!=='RUMMY'&&filter!=='FIVEO'&&(!['DURAK','OFC'].includes(filter)")
    one("mode==='lobby'&&(filter==='FIVEO'?",
        """mode==='lobby'&&(filter==='RUMMY'?
   h(Rummy515,{key:'rummy-'+uid,body:true,uid,scope:'world',paused,
    onWallet:n=>onBalance(w=>w.balance===n?w:{...w,balance:n}),
    onClose:()=>{setFilter('All');refresh(true)}}):filter==='FIVEO'?""")
    one("""g.id==='rummy'?React.createElement(Rummy514,{
    key:JSON.stringify([g.id,user.uid,CLUB_ID]),uid:user.uid,scope:CLUB_ID
  })""", """g.id==='rummy'?React.createElement(Rummy515,{
    key:JSON.stringify([g.id,user.uid,CLUB_ID]),uid:user.uid,scope:CLUB_ID,
    selected:tab==='rummy',onPick:()=>setTab('rummy')
  })""")
    one("tab === 'fiveo' && React.createElement(FiveLobby,{",
        """tab === 'rummy' && React.createElement(Rummy515,{
    key:'rummy-'+CLUB_ID+'-'+user.uid,body:true,scope:CLUB_ID,uid:user.uid,onClose:()=>setTab('poker')
  }), tab === 'fiveo' && React.createElement(FiveLobby,{""")
    check=source
    for after,before in reversed(changes):
        assert check.count(after)==1
        check=check.replace(after,before,1)
    assert check==base
    return source
