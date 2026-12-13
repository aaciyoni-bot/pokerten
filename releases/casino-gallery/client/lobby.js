import {currentUser,call,clubId} from './api.js';
import {EXTRA_GAMES,sharedGames} from './ui-values.js';
const $=s=>document.querySelector(s),names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};
const fmt=(n,signed=false)=>n.toLocaleString('en-US',{maximumFractionDigits:2,signDisplay:signed?'exceptZero':'auto'});
const pageSize=10;
const escapeName=name=>String(name||'Player').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const tone=n=>n>0?'positive':n<0?'negative':'';
function validTotals(r){
 return r&&[r.hands,r.stakeCents,r.payoutCents,r.netCents,r.houseCents].every(Number.isSafeInteger)&&
   r.hands>=0&&r.stakeCents>=0&&r.payoutCents>=0&&r.payoutCents-r.stakeCents===r.netCents&&r.houseCents===-r.netCents;
}
function reportMarkup(r){
 if(r?.clubId!==clubId||!validTotals(r))throw Error('Invalid club report');
 const item=(label,n,signed=false)=>'<div><dt>'+label+'</dt><dd class="'+(signed?tone(n):'')+'">'+fmt(n,signed)+'</dd></div>';
 return '<dl>'+item('Hands played',r.hands)+item('Wagered',r.stakeCents/100)+item('Paid out',r.payoutCents/100)+
   item('Player net',r.netCents/100,true)+item('House net',r.houseCents/100,true)+'</dl>'+
   '<button type="button" id="casino-players-toggle" aria-expanded="false" aria-controls="casino-players">Player results</button>'+
   '<div id="casino-players" hidden></div>';
}
function playerMarkup(p){
 if(!validTotals(p)||typeof p.name!=='string'||!Array.isArray(p.games)||!p.games.length||p.games.length>sharedGames.length||
   new Set(p.games.map(g=>g.game)).size!==p.games.length||
   !p.games.every(g=>sharedGames.includes(g.game)&&validTotals(g)&&g.hands>0)||
   !['hands','stakeCents','payoutCents'].every(k=>p.games.reduce((n,g)=>n+g[k],0)===p[k]))throw Error('Invalid player totals');
 const name=escapeName(p.name);
 const net=r=>'<strong class="'+tone(r.netCents)+'">'+fmt(r.netCents/100,true)+'</strong>';
 const cell=(label,n)=>'<td><span aria-hidden="true">'+label+'</span>'+n+'</td>';
 const row=(label,g)=>'<tr><th scope="row">'+label+'</th>'+cell('Hands',fmt(g.hands))+cell('Wagered',fmt(g.stakeCents/100))+
    cell('Paid out',fmt(g.payoutCents/100))+cell('Net',net(g))+'</tr>';
 return '<details class="casino-player"><summary class="casino-result-line"><bdi>'+name+'</bdi><span>'+fmt(p.hands)+'</span>'+
   '<span class="casino-wide">'+fmt(p.stakeCents/100)+'</span><span class="casino-wide">'+fmt(p.payoutCents/100)+'</span>'+net(p)+'</summary>'+
   '<table aria-label="Game results for '+name+'"><thead><tr><th>Game</th><th>Hands</th><th>Wagered</th><th>Paid out</th><th>Net</th></tr></thead>'+
   '<tbody>'+p.games.map(g=>row(names[g.game],g)).join('')+'</tbody>'+
   (p.games.length>1?'<tfoot>'+row('All games',p)+'</tfoot>':'')+'</table></details>';
}
function playersMarkup(r,page){
 if(r?.clubId!==clubId||!Array.isArray(r.players)||r.players.length>pageSize||
   !(r.nextCursor===null||typeof r.nextCursor==='string'&&r.nextCursor.length>0))throw Error('Invalid player page');
 const rows=r.players.length?'<div class="casino-result-line casino-result-head"><span>Player</span><span>Hands</span>'+
    '<span class="casino-wide">Wagered</span><span class="casino-wide">Paid out</span><span title="Net result in Casino chips">Casino</span></div>'+
    r.players.map(playerMarkup).join(''):'<p>No player results yet.</p>';
 const nav=page||r.nextCursor?'<nav aria-label="Player results pages"><button type="button" data-page="previous" '+(page?'':'disabled')+'>Previous</button>'+
   '<span>Page '+(page+1)+'</span><button type="button" data-page="next" '+(r.nextCursor?'':'disabled')+'>Next</button></nav>':'';
 return rows+nav;
}
function bindPlayers(){
 const button=$('#casino-players-toggle'),list=$('#casino-players');
 let cursors=[null],page=0,loading=false;
 async function load(index){
  if(loading||list.hidden||index<0||index>=cursors.length)return;
  loading=true;list.textContent='Loading player results…';
  try{
   const data=await call('pkCasinoBetaGate',{clubId,op:'players',limit:pageSize,...(index?{cursor:cursors[index]}:{})});
   if(list.hidden||!list.isConnected)return;
   list.innerHTML=playersMarkup(data,index);
   page=index;cursors.length=page+1;
   if(data.nextCursor)cursors.push(data.nextCursor);
   if(index||list.getBoundingClientRect().top<0)button.scrollIntoView({block:'nearest'});
  }catch(e){
   if(!list.hidden)list.textContent='Player results unavailable. Close and reopen to try again.';
  }finally{loading=false}
 }
 button.addEventListener('click',()=>{
  list.hidden=!list.hidden;button.setAttribute('aria-expanded',String(!list.hidden));
  if(list.hidden){list.textContent='';return}
  if(loading){list.textContent='Loading player results…';return}
  cursors=[null];page=0;load(0);
 });
 list.addEventListener('click',e=>{
  const action=e.target.closest('button[data-page]')?.dataset.page;
  if(action==='next'||action==='previous')load(page+(action==='next'?1:-1));
 });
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
   if(!panel.hidden&&panel.isConnected){panel.innerHTML=markup;bindPlayers()}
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
 const games=sharedGames.map(game=>{
   const url='table.html?club='+encodeURIComponent(clubId)+'&game='+game;
   const name=names[game];
   return '<a class="casino-game" data-game="'+game+'" href="'+url+'" aria-label="Enter table: '+name+'">'+
     '<img alt="" width="876" height="584" src="art/'+game+'.webp" draggable="false">'+
     '<div class="game-label"><h2>'+name+'</h2><span class="game-play" aria-hidden="true"></span></div></a>';
 });
 $('#casino-lobby').innerHTML=strip+'<nav class="casino-grid" aria-label="Casino games">'+games.join('')+'</nav>';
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
initialize();
