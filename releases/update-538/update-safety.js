/* 538: shared, fail-closed update gate. Never write to a game or wallet. */
(function(w){
 'use strict';
 const surfaces='.poker-room,.card-game-room,.w491-game,.ww-game,.ft-overlay,.wx-practice,.additional-table-lobby,dialog.wg501[open],dialog.pt-cup513-surface[open],dialog.pt-rummy514[open][data-full="true"],iframe[src^="casino/world483.html"]';
 let scene='auth',world=null,epoch=0,wasActive=false;
 const view=()=>String(scene||w.__pkAppView||'auth');
 const active=()=>view().endsWith('-table')||String(w.__pkAppView||'').endsWith('-table')||!!document.querySelector(surfaces);
 const notify=()=>w.dispatchEvent(new Event('pk-update-context-538'));
 function sync(){const playing=active();document.documentElement.toggleAttribute('data-pk-playing-538',playing);if(playing!==wasActive){wasActive=playing;epoch++;notify();}}
 function setView(v){const changed=scene!==v;if(changed){scene=v;epoch++}sync();if(changed)notify()}
 function setWorld(v){const next=v?{uid:String(v.uid||''),safe:v.safe===true}:null;
   const changed=JSON.stringify(next)!==JSON.stringify(world);if(changed){world=next;epoch++}sync();if(changed)notify();}
 const resume=()=>{try{return w.localStorage.getItem('pkResume')}catch{return 'unknown'}};
 function localSafe(v=view(),allowResume=false){
   if(document.hidden||active()||!['auth','clubs','lobby','world'].includes(String(v)))return false;
   if(!allowResume&&resume())return false;
   if(v==='world'&&(!world?.safe||world.uid!==w.fb?.auth?.currentUser?.uid))return false;
   return true;
 }
 function livePlayer(t,uid){const p=t?.players?.[uid];return !!p&&!t.archived&&!t.spinDone&&!t.tournament?.finished&&!t.tournament?.cancelled&&!p.left&&!['left','out'].includes(p.status)}
 function bounded(p,ms=8000){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms)})]).finally(()=>clearTimeout(timer))}
 async function clearStaleResume(){
   try{
     const saved=resume(),f=w.fb,uid=f?.auth?.currentUser?.uid;
     if(!saved||!uid||!f.getDocFromServer||!localSafe(view(),true))return !saved;
     if(w.localStorage.getItem('pkUnionResume_'+uid))return false;
     const generation=epoch,r=await bounded(f.getDocFromServer(f.doc(f.db,'tables',saved)));
     if(epoch!==generation||f.auth.currentUser?.uid!==uid||resume()!==saved||!localSafe(view(),true))return false;
     if(r.exists()&&livePlayer(r.data(),uid))return false;
     w.localStorage.removeItem('pkResume');return true;
   }catch{return false}
 }
 async function verify(){
   const stamp=epoch;
   try{
     const f=w.fb;if(!f?.auth?.authStateReady||!localSafe(view(),true))return false;
     await bounded(f.auth.authStateReady());
     const uid=f.auth.currentUser?.uid;
     if(resume()&&(!uid||!await clearStaleResume()))return false;
     if(!localSafe()||stamp!==epoch)return false;
     if(!uid)return !f.auth.currentUser&&stamp===epoch&&localSafe();
     const a=await bounded(f.getDocs(f.query(f.collection(f.db,'memberships'),f.where('uid','==',uid))));
     if(a.metadata.fromCache||f.auth.currentUser?.uid!==uid||stamp!==epoch||!localSafe())return false;
     const clubs=[...new Set(a.docs.map(x=>x.data()).filter(x=>x.status==='approved').map(x=>x.clubId))];
     if(clubs.some(x=>typeof x!=='string'||!x))return false;
     const rows=await bounded(Promise.all(clubs.map(clubId=>f.fx('pkCanInstallUpdate',{clubId}))),12000);
     return rows.every((r,i)=>r?.allowed===true&&r.uid===uid&&r.clubId===clubs[i])&&f.auth.currentUser?.uid===uid&&stamp===epoch&&localSafe();
   }catch{return false}
 }
 // Any interaction or view change invalidates a pending automatic restart.
 for(const e of ['pointerdown','keydown','touchstart'])document.addEventListener(e,()=>{epoch++},{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{epoch++;sync();notify()});
 function observe(){if(!document.body)return;new MutationObserver(records=>{
   if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(el=>el.nodeType===1&&(el.matches(surfaces)||el.querySelector(surfaces)))))sync()
 }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-full']});sync()}
 if(document.body)observe();else document.addEventListener('DOMContentLoaded',observe,{once:true});
 w.PokerUpdateSafety538={active,localSafe,verify,clearStaleResume,setView,setWorld,stamp:()=>epoch};
})(window);
