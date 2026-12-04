"""Add the guest flow to the current compiled web and native entry points."""
from pathlib import Path
ROOT=Path(__file__).resolve().parent

def once(s,a,b):
    if s.count(a)!=1: raise ValueError('Client source changed near '+a[:60])
    return s.replace(a,b,1)

def entry(s):
    s=once(s,'assets/js/poker-auth.js?v=379','assets/js/poker-auth.js?v=443')
    s=once(s,'assets/js/club-cashier.js?v=385','assets/js/club-cashier.js?v=443')
    s=once(s,'[authLoading, setAuthLoading] = useState(false)','[authLoading, setAuthLoading] = useState(true)')
    start=s.index('if (!fbReady) return;\n    let stopped = false, attempt = 0, identityUid = null;')
    a=s.index('    const unsub = ',start)
    s=s[:a]+'    let restoreOnFirstAuth = true;\n'+s[a:]
    anchor='      if (!user) { setAuthLoading(false);'
    s=once(s,anchor,'''      if (!user && restoreOnFirstAuth) {
        restoreOnFirstAuth=false;
        try { await window.PokerAuthUI.restore(); } catch {}
        if (stopped || current !== attempt || window.fb.auth.currentUser) return;
      }
      restoreOnFirstAuth=false;
'''+anchor)
    s=s.replace('() => window.fb.signOut(window.fb.auth)', '() => {window.PokerAuthUI.pauseResume();return window.fb.signOut(window.fb.auth);}')
    start=s.index('function AuthView('); end=s.index('function LeadersView(',start)
    form=s[start:end]
    legacy_default="[step, setStep] = useState('code')"
    if legacy_default in form:
        form=once(form,legacy_default,"[step, setStep] = useState('idle')")
    if "[step, setStep] = useState('idle')" not in form: raise ValueError('Unknown sign-in landing state')
    form=once(form,"step === 'code' ? ' login-page--code'","step !== 'idle' ? ' login-page--code'")
    form=once(form,"h('button', {type:'button', onClick:googleLogin","step === 'idle' && h('button', {type:'button', onClick:googleLogin")
    form=once(form,"try { await window.PokerAuthUI.withTimeout(window.fb.signIn()","try { window.PokerAuthUI.pauseResume(); await window.PokerAuthUI.withTimeout(window.fb.signIn()")
    form=once(form,"'Sign in with Google'","'Continue with Google'")
    form=once(form,"h('div', {className:'login-divider'","step === 'idle' && h('div', {className:'login-divider'")
    form=once(form,"setStep('code')","setStep('guest')")
    form=once(form,"'Sign in with player code'","'Play as a Guest'")
    a=form.index("h('div', {className:'login-code-panel'}"); b=form.index("        h('footer'",a)
    form=form[:a]+"h(window.PokerAuthUI.GuestLogin,{loading:loading||googleBusy,onBack:()=>setStep('idle')})),\n"+form[b:]
    a=form.index('          h(AppReleaseControls)');b=form.index('\n}',a)
    form=form[:a].rstrip().rstrip(',')+'))));'+form[b:]
    s=s[:start]+form+s[end:]
    start=s.index('function ClubsView(');end=s.index('function ProfileView(',start)
    clubs=s[start:end]; pos=clubs.index('onClick: () => {window.PokerAuthUI.pauseResume()')
    pos=clubs.rindex('React.createElement("button"',0,pos)
    clubs=clubs[:pos]+"React.createElement(window.PokerAuthUI.PlayerId,{user,chips:directoryReady?myMems.filter(m=>m.status==='approved').reduce((sum,m)=>sum+(Number(m.balance)||0),0):undefined}), "+clubs[pos:]
    s=s[:start]+clubs+s[end:]
    start=s.index('function ReferenceLobbyHeader(');end=s.index('function CardTableSetup(',start)
    sec=s[start:end]; nick="" if "className:'pt-lobby-player'" in sec else "h('strong',{dir:'auto'},user.username),"
    sec=once(sec,"h('section',{className:'reference-club-card'",nick+"h(window.PokerAuthUI.PlayerId,{user}),h('section',{className:'reference-club-card'")
    s=s[:start]+sec+s[end:]
    s=s.replace("isMe ? 'You' : p.name","isMe ? (user.isGuest ? user.username : 'You') : p.name").replace("name:isMe?'You':p.name","name:isMe?(user.isGuest?user.username:'You'):p.name")
    start=s.index('id: "bo-players"');pos=s.index('}, React.createElement("div", {',start)+3
    s=s[:pos]+"React.createElement(window.PokerAuthUI.PlayerLookup,{key:directoryScope,clubId:CLUB_ID,viewer:user,members:usersList,call:pokerCommand,onSaved:()=>setDirectoryAttempt(n=>n+1)}), "+s[pos:]
    s=once(s,'members:usersList,treasury,accounting:currentAccounting','members:usersList,agentOnly:isAgentOnly,treasury:isAgentOnly?(usersList.find(m=>m.uid===user.uid)||user):treasury,accounting:currentAccounting')
    return once(s,'canTransfer:canAdmin&&!directoryError','canTransfer:(canAdmin||isAgentOnly)&&!directoryError')

def cashier(s):
    s=once(s,'canTransfer=false,clubId','canTransfer=false,agentOnly=false,clubId')
    s=once(s,"const storageKey='pk-counter:'","const storageKey=(agentOnly?'pk-agent-counter:':'pk-counter:')")
    s=once(s,'const people=members.filter(human)',"const people=members.filter(m=>!agentOnly||(m.agentUid===viewerId&&m.role==='player'&&m.status==='approved'&&!m.removedFromClub)).filter(human)")
    s=once(s,"await call('pkClubMember',{clubId,targetUid:item.uid,op:'cashier-transfer'","await call(agentOnly?'pkGuestCashierSend':'pkClubMember',{clubId,targetUid:item.uid,op:agentOnly?'agent-cashier-send':'cashier-transfer'")
    s=once(s,"...(canTransfer?[['history'","...(canTransfer&&!agentOnly?[['history'")
    s=once(s,"className:'cashier-footer'},h('button'","className:'cashier-footer'},!agentOnly&&h('button'")
    s=once(s,"h('span',null,'Club Balance')","h('span',null,agentOnly?'Your balance':'Club Balance')")
    s=once(s,"total<=Number(treasury.balance)","total<=(agentOnly?available(treasury):Number(treasury.balance))")
    s=once(s,"'Club Balance: '+money(treasury.balance)","(agentOnly?'Your balance: ':'Club Balance: ')+money(treasury.balance)")
    return s
