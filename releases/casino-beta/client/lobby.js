import {currentUser,call,clubId} from './api.js';
import {EXTRA_GAMES,sharedGames} from './ui-values.js';
const $=s=>document.querySelector(s),names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};
function lobby(){
 $('#casino-lobby').innerHTML='<div class="casino-grid">'+sharedGames.map((g,i)=>'<article class="casino-game"><span class="casino-icon">'+['♠','♣','♦','♥'][i%4]+'</span><h2>'+names[g]+'</h2><a href="table.html?club='+encodeURIComponent(clubId)+'&game='+g+'">Enter table</a></article>').join('')+'</div>'
}
async function initialize(){
 $('#casino-lobby').textContent='Connecting to POKERTEN…';
 try{
  if(!await currentUser()||!clubId){$('#casino-lobby').innerHTML='<p>Sign in through POKERTEN and enter Casino from your club.</p><a href="../">Return to POKERTEN</a>';return}
  const g=await call('pkCasinoBetaGate',{clubId,op:'status'});
  if(!g.enabled||g.clubId!==clubId||g.balanceMode!=='isolated')throw Error('Access unavailable');
  if(!g.accepted){
   $('#casino-lobby').textContent='';const modal=$('#casino-consent'),box=$('#casino-agree');
   modal.addEventListener('cancel',e=>e.preventDefault());modal.showModal();
   box.addEventListener('change',async()=>{if(!box.checked)return;box.disabled=true;$('#consent-status').textContent='';
    try{await call('pkCasinoBetaGate',{clubId,op:'accept',accepted:true});modal.close();lobby()}
    catch(e){box.disabled=false;box.checked=false;$('#consent-status').textContent='Could not save the confirmation. Please try again.'}
   });return
  }
  lobby()
 }catch(e){$('#casino-lobby').innerHTML='<p>Casino is not available for this account.</p><a href="../">Return to POKERTEN</a>'}
}
initialize()
