from pathlib import Path
import hashlib
def sha(b):return hashlib.sha256(b).hexdigest()
def rep(s,a,b):
    if s.count(a)!=1: raise ValueError((a[:66],s.count(a)))
    return s.replace(a,b)
def auth(raw):
    s=raw.decode()
    s=rep(s,"    useEffect(()=>{let live=true;deviceAccount().then(r=>{if(live)setSaved(r);}).catch(()=>{});return()=>{live=false;};},[]);","""    const [desktop]=useState(()=>document.documentElement.classList.contains('pt-desktop'));
    const [checking,check]=useState(desktop),[failed,fail]=useState(false),[attempt,retry]=useState(0);
    useEffect(()=>{
      let live=true;
      deviceAccount().then(r=>{if(live){setSaved(r);check(false)}}).catch(()=>{if(live&&desktop){fail(true);check(false)}});
      return()=>{live=false}
    },[attempt]);
    if(checking||failed)return h('div',{className:'login-code-panel'},
      h('p',{role:'status'},checking?'Checking this browser for your guest account…':'Guest storage unavailable. Allow site storage and retry.'),
      failed&&h('button',{type:'button',onClick:()=>{fail(false);check(true);retry(i=>i+1)}},'Retry'),
      h('button',{type:'button',className:'login-back',onClick:onBack},'Back'));""")
    s=rep(s,"try{await login(await deviceAccount(nickname));}","""try{
        const record=desktop&&saved?await deviceAccount():await deviceAccount(nickname);
        if(desktop&&saved&&record?.deviceKey!==saved.deviceKey)throw Error('Guest account changed');
        await login(record);
      }""")
    s=rep(s,"        saved?h('p',null,'Continue as '","""        desktop&&!saved&&h('p',null,'No guest account was found in this browser. A new nickname creates a new Player ID. To use an existing account, go back and sign in as before.'),
        saved?h('p',null,'Continue as '""")
    return s.encode()
def web(raw):
    if sha(raw)!='f8b9111bf9664bfd8d2a035085a3abf4f07ac1276ab95bc0cfec71ab463e0ede':raise ValueError('Unexpected shell')
    s=raw.decode()
    def edit(a,b):
        nonlocal s
        s=rep(s,a,b)
    edit('name="app-version" content="480"','name="app-version" content="481"')
    edit('app-update.js?v=480','app-update.js?v=481')
    edit('poker-auth.js?v=444','poker-auth-481.js')
    edit('</head>', '<style>'+Path(__file__).with_name('desktop.css').read_text()+'</style></head>')
    edit('const [membershipsReadyUid, setMembershipsReadyUid] = useState(\'\');',"""const [membershipsReadyUid, setMembershipsReadyUid] = useState('');
  const [confirmedMemberUid,confirmMemberUid]=useState('');""")
    edit('const unsubM = window.fb.onSnapshot(memQ, snap => {',"""const desktopAccount=!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>1&&/Mac/i.test(navigator.platform||''));
    let listening=true;
    const receiveMembers=snap=>{
      if(!listening)return;
      if(desktopAccount)confirmMemberUid(snap.metadata?.fromCache?'':dbUser.uid);""")
    edit('    });\n    return () => {\n      unsubC();\n      unsubM();',"""    };
    const unsubM=desktopAccount?window.fb.onSnapshot(memQ,{includeMetadataChanges:true},receiveMembers,()=>{if(listening)confirmMemberUid('')}):window.fb.onSnapshot(memQ,receiveMembers);
    return () => {
      listening=false;
      if(desktopAccount)confirmMemberUid('');
      unsubC();
      unsubM();""")
    edit('    myMems: myMems,',"""    key:dbUser.uid,
    myMems: myMems,
    confirmed:confirmedMemberUid===dbUser.uid,""")
    edit('  directoryReady = true,','  directoryReady = true, confirmed=false,')
    edit('  const desktopClubs=useDesktopPokerTable();',"""  const desktopClubs=useDesktopPokerTable();
  const verified=directoryReady&&confirmed;
  const [sent,setSent]=useState(null),locking=useRef(false);
  const [sending,setSending]=useState(false);""")
    edit("  const memOf = cid => myMems.find(m => m.clubId === cid);","""  const memOf = cid => myMems.find(m => m.clubId === cid&&(!desktopClubs||m.uid===user.uid));
  const stateFor=id=>{
    const m=memOf(id);
    if(!verified)return 'checking';
    if(m?.status==='banned')return 'blocked';
    if(god||m?.status==='approved'&&!m.removedFromClub)return 'member';
    if(sent===id||m?.status==='pending'&&!m.removedFromClub)return 'pending';
    if(!m||m.status==='rejected'||m.removedFromClub)return 'join';
    return 'blocked';
  };""")
    edit("return m && m.status === 'approved' || god;", "return desktopClubs?stateFor(c.id)==='member':m && m.status === 'approved' || god;")
    edit("return m && m.status !== 'approved' && !m.removedFromClub && !god;","return desktopClubs?['pending','blocked'].includes(stateFor(c.id)):m && m.status !== 'approved' && !m.removedFromClub && !god;")
    edit("if (god || memOf(hit.id)?.status === 'approved') onEnter(hit);","if (!desktopClubs&&(god || memOf(hit.id)?.status === 'approved')) onEnter(hit);")
    edit("  const submitJoin = async (club, agent) => {","""  const latestJoin=useRef(null);
  latestJoin.current=id=>verified&&window.fb?.auth?.currentUser?.uid===user.uid&&stateFor(id)==='join';
  useEffect(()=>()=>{latestJoin.current=null},[]);
  const submitJoin = async (club, agent) => {""")
    edit("try{await pokerCommand('pkJoinClub'", """if(desktopClubs&&(locking.current||!latestJoin.current?.(club.id)))return;
    if(desktopClubs){locking.current=true;setSending(true)}
try{await pokerCommand('pkJoinClub'""")
    edit("showToast(\"Join request sent.\",'success');}catch(e){showToast(e.message||String(e),'error');}", """if(desktopClubs)setSent(club.id);showToast("Join request sent.",'success');}catch(e){showToast(e.message||String(e),'error');}finally{if(desktopClubs){locking.current=false;setSending(false)}}""")
    edit('  const requestJoin = async club => {',"""  useEffect(()=>{if(desktopClubs&&joinFor&&stateFor(joinFor.id)!=='join')setJoinFor(null)},[joinFor,myMems,verified,desktopClubs,sent]);
  useEffect(()=>{if(sent&&memOf(sent))setSent(null)},[myMems]);
  const requestJoin = async club => {""")
    edit('className: "mb-4 shrink-0"', 'className: "mb-4 shrink-0"+(desktopClubs?" pc-search":"")')
    edit('  }))), foundClub && availableClubs',"""  }))), desktopClubs&&foundClub&&availableClubs.some(c=>c.id===foundClub.id)&&(()=>{
    const club=availableClubs.find(c=>c.id===foundClub.id), state=stateFor(club.id), h=React.createElement;
    return h('section',{className:'pc-found','aria-label':'Club search result'},
      h('small',null,'SEARCH RESULT'),h(ClubArtwork,{club}),
      h('button',{type:'button',disabled:sending||!['member','join'].includes(state),
        onClick:()=>state==='member'?onEnter(club):requestJoin(club)},
        {checking:'Checking membership…',member:'Enter Club',pending:'Pending Approval',blocked:'Access suspended',join:'Request to Join'}[state]))
  })(), !desktopClubs && foundClub && availableClubs""")
    edit('  })), foundClub && availableClubs','  })), !desktopClubs && foundClub && availableClubs')
    edit(')), !directoryReady ? React.createElement(\'div\', {role:',""")), (!directoryReady||desktopClubs&&!verified) ? React.createElement('div', {role:""")
    edit('directoryReady&&React.createElement(window.PokerUnions.Discovery','!desktopClubs&&directoryReady&&React.createElement(window.PokerUnions.Discovery')
    edit("React.createElement('p',null,'Enter a club code to join your first club.')","""React.createElement('div',{className:'pc-empty'},
      React.createElement('h3',null,'No clubs linked to this Player ID'),
      React.createElement('p',null,'Enter a six-digit code to find your club. If you already joined, check that your Player ID matches the one you used before.'))""")
    edit("'desktop-enter-link'},'Enter club →'","'desktop-enter-link'},'Enter Club →'")
    edit("m?.status==='banned'?'Access suspended':'Pending approval'","stateFor(c.id)==='blocked'?'Access suspended':'Pending Approval'")
    s=s.replace("React.createElement('strong',{dir:'auto',title:user.username},user.username||'Player')","React.createElement('strong',{dir:'auto',title:user.username},user.username||'Player'),user.isGuest&&React.createElement('small',null,'Guest')" ,1)
    return s.encode()
if __name__=='__main__':
    Path('web').write_bytes(web(Path('../desk480/web').read_bytes()))
    Path('auth.js').write_bytes(auth(Path('../fix23/p/assets/js/poker-auth.js').read_bytes()))
