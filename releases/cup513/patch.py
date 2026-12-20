"""One guarded launcher, two clients, no credentials or application data."""
from pathlib import Path
import hashlib
def patch(root, asset):
    f=root/'index.html'
    source=f.read_text()
    def replace(a,b):
        nonlocal source
        assert source.count(a)==1, (str(f), a[:125], source.count(a))
        source=source.replace(a,b,1)
    here=Path(__file__).resolve().parent
    code=(here/'launcher.js').read_text()
    css=(here/'launcher.css').read_text()
    code=code.replace('CUP_ASSET_PATH',asset).replace('CUP_ASSET_DIGEST',hashlib.sha256((root/asset).read_bytes()).hexdigest())
    replace('</head>', '<style id="pt-cup513">\n'+css+'</style>\n</head>')
    tag='function WorldPlay({uid,initial,onBalance,profile,wallet,layout,header,onClubs,paused}){'
    replace(tag, code+'\n'+tag)
    tag="  !paused&&mode==='lobby'&&state.worldFeatures?.liveRooms===1&&isGodUser(profile)&&h(WorldBotTables510,"
    replace(tag, """  !paused&&(mode==='mtt'||mode==='lobby'&&filter==='DURAK')&&
    h(durakCup513.World,{key:uid,uid,onReturn:()=>refresh(true)}),
"""+tag)
    tag='  const godLobbyCounts = window.PokerGodLobby?.useCounts({user, tables, clubId: CLUB_ID, isGodUser})'
    replace(tag, """  const cup513Enabled=durakCup513.useAvailability(user.uid,CLUB_ID,tab==='durak'||tab==='tours');
  const cup513Link=cup513Enabled&&React.createElement(durakCup513.Club,{key:JSON.stringify([CLUB_ID,user.uid]),uid:user.uid,scope:CLUB_ID});
"""+tag)
    tag="""  }, React.createElement(TournamentsTab, {
    game: "all","""
    replace(tag,"""  }, cup513Link, React.createElement(TournamentsTab, {
    cup513Enabled, game: "all",""")
    tag="""tab === 'durak' && React.createElement("div", {
    className: "animate-fade-in"
  }, React.createElement("div", {"""
    replace(tag,tag.replace('}, React.createElement(', '}, cup513Link, React.createElement('))
    tag="""  })), React.createElement("div", {
    className: "border-t border-white/5 my-8"
  }), React.createElement(TournamentsTab, {
    game: "durak","""
    replace(tag,"""  })), (!cup513Enabled||tournaments.some(t=>!t.archived&&t.game==='durak'&&(t.clubId||'main')===CLUB_ID))&&React.createElement(TournamentsTab, {
    cup513Enabled, game: "durak",""")
    tag='function TournamentsTab({\n  user,'
    replace(tag,tag+'\n  cup513Enabled=false,')
    tag="""  const createTournament = async () => {
    if(unionClubContext(clubSettings).unionBadge?.role==='member')return;"""
    replace(tag,tag+"""\n    if(cup513Enabled&&effGame==='durak')return showToast('Open Durak tournaments above to create a new event.','info');""")
    tag="""'New table'), !(unionClubContext(clubSettings).unionBadge?.role==='member') && canManageGame(user, 'poker')"""
    replace(tag,tag.replace("), !", "), !(cup513Enabled&&game==='durak') && !"))
    tag="""  }, GAMES.filter(g => g.live).map(g => React.createElement("option", {"""
    replace(tag,tag.replace('g.live','g.live&&(!cup513Enabled||g.id!==\'durak\')'))
    f.write_text(source)
