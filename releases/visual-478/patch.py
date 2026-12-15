"""Only the club picker and safe, static launch brand change; game code stays intact."""
from pathlib import Path
import re, subprocess
ROOT=Path(__file__).resolve().parent
def require(test,message):
    if not test:raise ValueError(message)
def replace(s,a,b,n=1):
    require(s.count(a)==n,'Unexpected template: '+a[:110])
    return s.replace(a,b)
def patch(body,native=False):
    s=body.decode()
    s=replace(s,'<meta name="app-version" content="477">','<meta name="app-version" content="478">')
    script=('native-update.js' if native else 'app-update.js')
    s=replace(s,script+'?v=477"',script+'?v=478"')
    s=replace(s,'</head>','<style id="pt-picker-478">\n'+(ROOT/'picker.css').read_text()+'\n</style>\n</head>')
    # No native video element or artificial intro delay: the static image works offline.
    a=s.index('function PokerLaunchBrand('); b=s.index('root.render(React.createElement(PokerLaunch));',a)
    launch=s[a:b]
    launch=replace(launch,'function PokerLaunchBrand({notice,playIntro,onIntroEnd}){','function PokerLaunchBrand({notice}){')
    launch,nn=re.subn(r"      playIntro && React\.createElement\('video',\{[^\n]+\}\),\n",'',launch)
    require(nn==1,'Missing 477 startup video')
    launch,nn=re.subn(r" const\[playIntro,setPlayIntro\]=useState\([^\n]+\n useEffect\(\(\)=>\{if\(!playIntro\)[^\n]+\n",'',launch)
    require(nn==1,'Missing intro delay')
    launch=replace(launch,'if(ready&&!playIntro)','if(ready)')
    launch=replace(launch,'{notice:message,playIntro,onIntroEnd:()=>setPlayIntro(false)}','{notice:message}')
    require('playIntro' not in launch and 'video' not in launch,'Launch still depends on video')
    s=s[:a]+launch+s[b:]
    # Existing footer controls gain an optional logout slot without altering other screens.
    s=replace(s,'function AppReleaseControls() {','function AppReleaseControls({onLogout}={}) {')
    s=replace(s,"    status && React.createElement('div',{role:'status',style:{flexBasis:'100%',textAlign:'center',color:'inherit'}},status));",
      """    onLogout && React.createElement('button',{type:'button',onClick:onLogout,className:'pt478-logout'},React.createElement('i',{className:'fa-solid fa-right-from-bracket','aria-hidden':true}),' Log out'),
    status && React.createElement('div',{role:'status',style:{flexBasis:'100%',textAlign:'center',color:'inherit'}},status));""")
    a=s.index('function ClubsView('); b=s.index('\nfunction ',a+1); c=s[a:b]
    c=replace(c,'(desktopClubs?" desktop-clubs":"")','(desktopClubs?" desktop-clubs":" pt-picker-478")')
    c=replace(c,'className: "max-w-2xl mx-auto animate-fade-in relative z-10 flex flex-col"','className: "max-w-2xl mx-auto animate-fade-in relative z-10 flex flex-col"+(desktopClubs?"":" pt478-layout")')
    start=c.index('React.createElement("h1", {className:"blue-wordmark"')
    end=c.index('!isStandalone && (canInstall || isIOS || isAndroidMob)',start)
    old=c[start:end].rstrip().rstrip(',')
    mobile="""React.createElement('div',{className:'pt478-header'},
       React.createElement('h1',{className:'pt478-wordmark'},React.createElement('img',{src:'assets/brand/login-wordmark-v336.webp',alt:'POKERTEN',width:1100,height:367,fetchPriority:'high'})),
       React.createElement('div',{className:'pt478-identity'},
          React.createElement('span',{className:'pt478-player'},React.createElement('img',{src:avatarUrl(user),alt:'',width:24,height:24}),React.createElement('strong',{dir:'auto',title:user.username},user.username||'Player')),
          React.createElement(window.PokerAuthUI.PlayerId,{user})),
       React.createElement('div',{className:'pt478-wallet'},React.createElement('span',{className:'pt478-chip','aria-hidden':true},'C'),React.createElement('strong',null,directoryReady?formatMoney(myMems.filter(m=>m.status==='approved').reduce((sum,m)=>sum+(Number(m.balance)||0),0)):'—'),React.createElement('span',null,'chips')))"""
    # WORLD is an independent web feature. Keep its actual navigation action on mobile too.
    if 'onClick:onWorld' in old:
        mobile=mobile.replace("React.createElement('div',{className:'pt478-wallet'},","React.createElement('button',{type:'button',className:'pt478-world',onClick:onWorld},'‹ WORLD'),React.createElement('div',{className:'pt478-wallet'},")
    c=c[:start]+"desktopClubs?React.createElement(React.Fragment,null,"+old+"):("+mobile+"), "+c[end:]
    c=replace(c,"d.c?React.createElement(window.PokerUnions.PickerCard,{club:d.c,card:unionCards[d.c.id],code:clubCode(d.c.id),owner:d.c.ownerUid===user.uid})",
      """d.c?React.createElement('div',{className:'pt478-club-face'},
          React.createElement('div',{className:'pt478-club-brand'},
            d.c.logo&&React.createElement('img',{src:d.c.logo,alt:'',draggable:false,decoding:'async',onError:e=>{e.currentTarget.hidden=true;}}),
            React.createElement('strong',{dir:'auto'},d.c.name)),
          React.createElement('div',{className:'pt478-club-id'},'ID ',clubCode(d.c.id)),
          React.createElement(window.PokerUnions.Counts,{club:d.c,card:unionCards[d.c.id]}),
          React.createElement(window.PokerUnions.Badge,{club:d.c,card:unionCards[d.c.id]}))""")
    # The badge is now printed directly on the card, not repeated below it.
    c=replace(c,"        selected.c&&React.createElement(window.PokerUnions.Badge,{club:selected.c,card:unionCards[selected.c.id]}),\n",'')
    c=replace(c,'''React.createElement("div", {
    className: "blue-club-footer"
  }, "POKER WITH FRIENDS")''',
      """desktopClubs?React.createElement('div',{className:'blue-club-footer'},'POKER WITH FRIENDS'):React.createElement('footer',{className:'pt478-footer'},React.createElement(AppReleaseControls,{onLogout:()=>{window.PokerAuthUI.pauseResume();return window.fb.signOut(window.fb.auth);}}))""")
    s=s[:a]+c+s[b:]
    result=s.encode()
    main=result.split(b'<script>')[-1].split(b'</script>')[0]
    subprocess.run(['node','--check','-'],input=main,check=True)
    return result
