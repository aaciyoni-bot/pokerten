from pathlib import Path
import re,hashlib
HERE=Path(__file__).parent
def once(s,a,b):
 assert s.count(a)==1, repr(a[:120])+': '+str(s.count(a))
 return s.replace(a,b,1)
def index(s,native=False):
 if not native:
  s=once(s,'name="app-version" content="537"','name="app-version" content="538"')
  anchor='<script src="assets/js/app-update.js?v=537" defer></script>'
  replacement='<script src="assets/js/update-safety538.js?v=538" defer></script>\n    <script src="assets/js/app-update.js?v=538" defer></script>'
 else:
  anchor='<script src="assets/js/native-update.js?v=478" defer></script>'
  replacement='<script src="assets/js/update-safety538.js?v=538" defer></script>\n    <script src="assets/js/native-update.js?v=538" defer></script>'
 s=once(s,anchor,replacement)
 s=once(s,'<meta name="viewport"', '''<style>
 html[data-pk-playing-538] .pk-update-control-538,
 html[data-pk-playing-538] .app-update-notice{display:none!important}
 </style>
 <meta name="viewport"''')
 s=once(s,"const pending=React.useRef(false);\n  async function check() {\n    if (pending.current) return;","const pending=React.useRef(false);\n  async function check() {\n    if (pending.current || window.PokerUpdateSafety538?.active()) return;")
 s=once(s,"React.createElement('button',{type:'button',onClick:check,disabled:busy,'aria-label':'v'+release","React.createElement('button',{className:'pk-update-control-538',type:'button',onClick:check,disabled:busy,'aria-label':'v'+release")
 s=once(s,"status && React.createElement('div',{role:'status',style:{flexBasis:'100%',textAlign:'center',color:'inherit'}},status)","status && React.createElement('div',{className:'pk-update-control-538',role:'status',style:{flexBasis:'100%',textAlign:'center',color:'inherit'}},status)")
 # Use a server-derived WORLD snapshot, not just the surrounding page route.
 s=once(s,"const atFloor=mode==='casino'&&!!floorGame;\n const frame=React.useRef(null);","""const atFloor=mode==='casino'&&!!floorGame;
 React.useLayoutEffect(()=>{
   const safe=state.playVersion===1 && Number.isFinite(state.serverNow) && mode==='lobby' &&
      !busy && !gate.current && !watching524 && !state.seat && !state.registered &&
      !(state.casino && state.casino.phase!=='settled') && !paused;
   window.PokerUpdateSafety538?.setWorld({uid,safe});
 },[uid,state,mode,busy,watching524,paused]);
 React.useLayoutEffect(()=>()=>window.PokerUpdateSafety538?.setWorld(null),[]);
 const frame=React.useRef(null);""")
 # Close the race from pressing Join before React commits the next render.
 s=once(s,"gate.current=quiet?'quiet':'user';if(!quiet){lock(true);report('')}","gate.current=quiet?'quiet':'user';if(!quiet){window.PokerUpdateSafety538?.setWorld({uid,safe:false});lock(true);report('')}")
 return s
def web(s):
 s=once(s,"const atTable=()=>String(view).endsWith('-table') ||","const atTable=()=>root.PokerUpdateSafety538?.active()===true || String(view).endsWith('-table') ||")
 s=once(s,"let dismissed=0, changes, active=false, generation=0;","let dismissed=0, changes, active=false, generation=0, autoPending=false, nextAuto=0;")
 # Auto upgrade has its own timer, independent of a previously dismissed banner.
 s=once(s,"const eligible=()=>verified && latest>current && latest!==dismissed;","""const eligible=()=>verified && latest>current && latest!==dismissed;
 const canAuto=()=>verified&&latest>current&&!atTable()&&!applying&&root.PokerUpdateSafety538?.localSafe(view,true);
 function autoInstall(){
   if(autoPending||!canAuto()||Date.now()<nextAuto)return;
   autoPending=true;const scheduled=root.PokerUpdateSafety538?.stamp();
   setTimeout(async()=>{
     try{
       if(!canAuto()||scheduled!==root.PokerUpdateSafety538?.stamp())return;
       nextAuto=Date.now()+30000;
       await apply(false,true);
     }finally{autoPending=false;if(canAuto()&&Date.now()>=nextAuto)autoInstall();}
   },700);
 }""")
 s=once(s,"if(checking||eligible()||applying||(banner&&!banner.hidden))observe();","if(checking||eligible()||applying||(banner&&!banner.hidden))observe();")
 s=once(s,"else if(changes){changes.disconnect();changes=null;}","else if(changes){changes.disconnect();changes=null;}\n    if(canAuto())autoInstall();")
 s=once(s,"async function apply(force=false){","async function apply(force=false,automatic=false){")
 s=once(s,"const started=generation;\n    if(applying)","const started=generation, safety=root.PokerUpdateSafety538, stamp=safety?.stamp();\n    if(applying)")
 s=once(s,"applying=true;render('Loading the latest app…');\n    try{","""applying=true;
    try{
      if(!safety||!await safety.verify()||atTable()||started!==generation||stamp!==safety.stamp()){
        if(!automatic&&!atTable())render(paused);
        return paused;
      }
      render('Loading the latest app…');""")
 s=once(s,"if(atTable()||started!==generation){hide();return paused;}\n      root.location.replace","if(atTable()||started!==generation||stamp!==safety.stamp()||!safety.localSafe()){hide();return paused;}\n      root.location.replace")
 s=once(s,"setView(next){view=next;reconcile();}","setView(next){view=next;root.PokerUpdateSafety538?.setView(next);reconcile();}")
 s=once(s,"setInterval(()=>check(),60000);","root.addEventListener('pk-update-context-538',reconcile);\n  setInterval(()=>{if(!document.hidden){check();reconcile();}},15000);")
 return s
def native(s):
 s=once(s,'version:"0.478.69",runtime:"android-13"','version:"0.478.70",runtime:"android-13"')
 # Keep bundled third-party code unchanged. Adjust only the existing app-specific controller.
 a=s.index('async function be(t){'); b=s.index('function Ne(',a)
 s=s[:a]+'async function be(t){try{await t.PokerUpdateSafety538?.clearStaleResume()}catch{}}'+s[b:]
 s=once(s,'a&&["auth","clubs"].includes(e)?"":e!=="lobby"','a&&["auth","clubs","world"].includes(e)&&window.PokerUpdateSafety538?.localSafe(e)?"":e!=="lobby"')
 s=once(s,'D=(u=y)=>Ne(v,h,o(),u||R),','D=(u=y)=>window.PokerUpdateSafety538?.localSafe(h)?Ne(v,h,o(),u||R):"Return to the lobby before updating.",')
 s=once(s,'s(!1)&&!m&&E()','s(!1)&&Date.now()-(m||0)>=60000&&E()')
 s=once(s,'z(u?6e4:15e3)','z(6e4)')
 s=once(s,'y&&U?.(),r({...x})','U?.(),r({...x})')
 s=once(s,'if(!(m&&!u))return m=!0,A=!1','if(!(!u&&Date.now()-(m||0)<60000))return m=Date.now(),A=!1')
 # Revalidate authenticated user, all approved memberships and active surface at time of install.
 a=s.index('verifyEntrance:async()=>{');b=s.index(',hasResume:',a)
 s=s[:a]+'verifyEntrance:async()=>!!await window.PokerUpdateSafety538?.verify(),verifySeat:async(e,n)=>{const ok=await window.PokerUpdateSafety538?.verify();return ok===true&&window.fb?.auth?.currentUser?.uid===e}'+s[b:]
 s=once(s,'return{start(){R=!0,i()},setView(u)', 'return{start(){R=!0,i()},contextChanged(){i()},setView(u)')
 s=once(s,'ready(){ke(),!Ce&&T&&(Ce=!0,T.start())},setView(t){T?.setView(t)}','''ready(){ke(),!Ce&&T&&(Ce=!0,T.start(),Promise.resolve(be(window)).then(()=>T.check()));},setView(t){window.PokerUpdateSafety538?.setView(t);T?.setView(t)}''')
 s=once(s,'setGameContext(t){T?.setGameContext(t)}};})();','''setGameContext(t){T?.setGameContext(t)}};if(T){const retry538=async()=>{if(!Ce)return;T.contextChanged();if(document.hidden||!window.PokerUpdateSafety538?.localSafe(String(window.__pkAppView||"auth"),true))return;await be(window);await T.check()};for(const e of ["pageshow","focus","online","pk-update-context-538"])window.addEventListener(e,retry538);setInterval(retry538,15000)}})();''')
 return s
