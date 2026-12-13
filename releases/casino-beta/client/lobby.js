import {currentUser,call,clubId} from './api.js';
import {EXTRA_GAMES,sharedGames} from './ui-values.js';
const $=s=>document.querySelector(s),names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};
const fmt=(n,signed=false)=>n.toLocaleString('en-US',{maximumFractionDigits:2,signDisplay:signed?'exceptZero':'auto'});
function reportMarkup(r){
 if(r?.clubId!==clubId||![r.hands,r.stakeCents,r.payoutCents,r.netCents,r.houseCents].every(Number.isSafeInteger)||
     r.hands<0||r.stakeCents<0||r.payoutCents<0||r.payoutCents-r.stakeCents!==r.netCents||r.houseCents!==-r.netCents)throw Error('Invalid club report');
 const item=(label,n,signed=false)=>'<div><dt>'+label+'</dt><dd class="'+(!signed||!n?'':n>0?'positive':'negative')+'">'+fmt(n,signed)+'</dd></div>';
 return '<dl>'+item('Hands played',r.hands)+item('Wagered',r.stakeCents/100)+item('Paid out',r.payoutCents/100)+
   item('Player net',r.netCents/100,true)+item('House net',r.houseCents/100,true)+'</dl>';
}
function bindReport(){
 const button=$('#club-report-toggle'),panel=$('#club-report');
 let pending=null;
 button.addEventListener('click',async()=>{
  const open=panel.hidden;
  button.setAttribute('aria-expanded',String(open));panel.hidden=!open;panel.textContent='';
  if(!open)return;
  panel.textContent='Loading club report…';
  if(pending)return;
  try{
   pending=call('pkCasinoBetaGate',{clubId,op:'summary'});
   const markup=reportMarkup(await pending);
   if(!panel.hidden)panel.innerHTML=markup;
  }catch(e){
   if(!panel.hidden)panel.textContent='Report unavailable. Close and reopen to try again.';
  }finally{pending=null}
 });
}
function lobby(g){
 if(g?.accepted!==true||g.enabled!==true||g.clubId!==clubId||g.balanceMode!=='isolated')throw Error('Access unavailable');
 const code=typeof g.clubCode==='string'&&/^\d{6}$/.test(g.clubCode)?' '+g.clubCode:'';
 const mode=g.shared===true?'Shared tables':'Club tables';
 const report=g.canReport===true;
 const strip='<div class="casino-club"><div class="casino-club-source"><strong>Club'+code+'</strong><span>'+mode+'</span></div>'+
  (report?'<button type="button" id="club-report-toggle" aria-expanded="false" aria-controls="club-report">Club report</button>':'')+'</div>'+
  (report?'<section id="club-report" aria-label="Club report in chips" aria-live="polite" hidden></section>':'');
 $('#casino-lobby').innerHTML=strip+'<div class="casino-grid">'+sharedGames.map((g,i)=>'<article class="casino-game"><span class="casino-icon">'+['♠','♣','♦','♥'][i%4]+'</span><h2>'+names[g]+'</h2><a href="table.html?club='+encodeURIComponent(clubId)+'&game='+g+'">Enter table</a></article>').join('')+'</div>';
 if(report)bindReport();
}
async function initialize(){
 $('#casino-lobby').textContent='Connecting to POKERTEN…';
 try{
  if(!await currentUser()||!clubId){$('#casino-lobby').innerHTML='<p>Sign in through POKERTEN and enter Casino from your club.</p><a href="../">Return to POKERTEN</a>';return}
  const g=await call('pkCasinoBetaGate',{clubId,op:'status'});
  if(g?.enabled!==true||g.clubId!==clubId||g.balanceMode!=='isolated')throw Error('Access unavailable');
  if(g.accepted!==true){
   $('#casino-lobby').textContent='';const modal=$('#casino-consent'),box=$('#casino-agree');
   modal.addEventListener('cancel',e=>e.preventDefault());modal.showModal();
   box.addEventListener('change',async()=>{if(!box.checked)return;box.disabled=true;$('#consent-status').textContent='';
    try{const accepted=await call('pkCasinoBetaGate',{clubId,op:'accept',accepted:true});lobby(accepted);modal.close()}
    catch(e){box.disabled=false;box.checked=false;$('#consent-status').textContent='Could not save the confirmation. Please try again.'}
   });return
  }
  lobby(g)
 }catch(e){$('#casino-lobby').innerHTML='<p>Casino is not available for this account.</p><a href="../">Return to POKERTEN</a>'}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('pagehide',()=>{$('#casino-lobby').textContent=''});
initialize()
