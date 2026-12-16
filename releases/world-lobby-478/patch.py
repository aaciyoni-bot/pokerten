import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
from pathlib import Path
here=Path(__file__).parent
def read(n):return (here/n).read_text()
for key in ['cup','hall','daily','spin','scratch']:
    art['assets/world13-'+key+'.png']=base64.b64decode(read(key+'.b64'),validate=True)
def patch(raw,native=False):
    s=raw.decode()
    brand=re.search(r"className:'pt-club-wordmark',style:\{backgroundImage:'url\((data:image/webp;base64,[^)]+)\)'",s)[1]
    s=replace(s,'</head>','<style id="world13">'+read('style.css').replace('BRANDURL',brand)+'</style></head>')
    i=s.index('function WorldRewards477(');j=s.index('\n}',i)
    a=s[i:j]
    a=a.replace("className:'wg-trio'","className:'x-rewards'").replace("'wg-hot'","'available'")
    a=a[:a.index("h('div',{className:'wg-mini'}")]+"h('img',{src:'assets/world13-'+kind+'.png',alt:''}),"+a[a.index("h('strong',null,title)"):]
    x=a.index(" const header=h(");z=a.index("h('div',{className:'ww-profile'}")
    rows=a[a.index("ready&&(()=>{"):a.index('})()),buttons)')]+"})()"
    a=a[:x]+read('header.js').replace('CLUB_ITEMS',rows)+a[z:a.index('  ready&&(()=>{')].rstrip()[:-1]+")),buttons,\n"+a[a.index('  error&&h('):]
    a=a.replace("className:'ww-root',dir","className:'ww-root w13','data-layout':layout,dir").replace('header,onClubs,paused','layout,header,onClubs,paused').replace("className:'ww-profile'","className:'x-user'")
    a=a.replace("ww-home'},header)","ww-home'},h('div',{className:'x-shell'},header))")
    s=s[:i]+a+s[j:]
    i=s.index('function WorldPlay(');j=s.index('\n}',i);a=s[i:j]
    a=a.replace('wallet,header,onClubs,paused','wallet,layout,header,onClubs,paused')
    u=a.index(' function tournament(e)');v=a.index('  const e=state.eventInfo;',u)
    b=a[u:v].replace('pt-tournament-','xt-').replace(' wc-event','').replace('assets/tournaments/gold-cup.webp','assets/world13-cup.png').replace("h('span',{className:'xt-freeroll'},'FREEROLL'),",'')
    a=a[:u]+b+a[v:]
    a=a.replace('},[mode]);\n function carousel','},[mode,layout]);\n function carousel')
    a=a.replace('seat=levels[current]','activeSeat=levels[current]').replace('},[game,mode]);\n function stakes(){','},[game,mode,layout]);\n function stakes(seat=activeSeat,inline=false){').replace("   h('div',{className:'wr-tools'}","   !inline&&h('div',{className:'wr-tools'}").replace("   h('div',{className:'wr-frame'","   !inline&&h('div',{className:'wr-frame'")
    a=a.replace("'Sit · '+fmt(buy)","h(React.Fragment,null,'Join table '+fmt(buy),h(WCoin,{size:24}))")
    a=a.replace(' if(atFloor)return h(\'iframe\'',read('list.js')+" if(atFloor)return h('iframe'")
    a=a.replace("className:'blue-game-picker ww-tabs ww-casino-nav'","className:'x-nav'").replace("className:'ww-casino-open'","className:'x-casino'").replace("className:'game-seg'+","className:'x-tab'+").replace("mode==='lobby'&&h(React.Fragment,null,\n   carousel(),","mode==='lobby'&&(layout==='list'?roomList():h(React.Fragment,null,\n   carousel(),").replace('stakes(),activity()),','stakes(),activity())),')
    a=replace(a,"casino/world11.html?game=","casino/world13.html?game=")
    a=a.replace('max-w-6xl mx-auto relative z-10','x-shell relative z-10')
    for marker in ['function stakes(seat=', 'function roomList()', "layout==='list'?roomList()", 'xt-title','x-nav']: require(marker in a,marker)
    return (s[:i]+a+s[j:]).encode()
if __name__=='__main__':
    for file,out in [('logo/web','web'),('logo/p/index.html','index.html')]:
        (here/out).write_bytes(patch(Path(file).read_bytes(),out!='web'))
