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
   '<tbody>'+p.games.map(g=>row('<i class="report-art art-'+g.game+'" aria-hidden="true"></i>'+names[g.game],g)).join('')+'</tbody>'+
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
// The portable shortcut contains routing data only, never a seat or wallet claim.
const resumeKey='pt-casino-resume:'+clubId;
const validTableId=id=>typeof id==='string'&&(id==='main'||/^[0-9a-f]{24}$/.test(id));
const roomUrl=(game,id)=>'table.html?club='+encodeURIComponent(clubId)+'&game='+game+'&tableId='+id;
function resumeMarkup(supported){
 try{
  const item=JSON.parse(sessionStorage.getItem(resumeKey));
  if(!item||!sharedGames.includes(item.game))return '';
  const {game,tableId='main'}=item;
  if(!validTableId(tableId)||(!supported&&tableId!=='main'))return '';
  const url=supported?roomUrl(game,tableId):'table.html?club='+encodeURIComponent(clubId)+'&game='+game;
  return '<a id="casino-resume" href="'+url+'"><i class="cover-frame art-'+game+'" aria-hidden="true"></i><strong>'+names[game]+'</strong><span>Resume</span></a>';
 }catch{return ''}
}
function validLimits(min,max){
 return Number.isInteger(min)&&Number.isInteger(max)&&min>=1&&max<=25&&min<=max;
}
const validRate=n=>Number.isInteger(n)&&n>=0&&n<=100;
const validFigures=t=>validRate(t.targetPct)&&validRate(t.reservePct)&&
 [t.stakeCents,t.houseCents,t.reserveCents].every(Number.isSafeInteger)&&
 t.stakeCents>=0&&t.houseCents<=t.stakeCents&&
 BigInt(t.reserveCents)===BigInt(Math.max(0,t.houseCents))*BigInt(t.reservePct)/100n;
function validDirectory(data,game,gate){
 const rows=data?.tables;
 return data?.clubId===clubId&&data.game===game&&typeof data.shared==='boolean'&&typeof data.canManage==='boolean'&&
   data.shared===!!gate.shared&&data.canReport===(gate.canReport===true)&&(!data.canManage||data.canReport)&&
   Array.isArray(rows)&&rows.length>=1&&rows.length<=12&&
   rows.every(t=>validTableId(t?.tableId)&&Number.isInteger(t.number)&&t.number>=1&&t.number<=12&&
     validLimits(t.min,t.max)&&Number.isInteger(t.occupied)&&t.occupied>=0&&t.occupied<=6&&typeof t.mine==='boolean'&&
     (!data.canReport||validFigures(t)))&&
   rows.some(t=>t.tableId==='main'&&t.number===1)&&new Set(rows.map(t=>t.tableId)).size===rows.length&&
   new Set(rows.map(t=>t.number)).size===rows.length&&rows.filter(t=>t.mine).length<=1;
}
const baseBet=game=>game==='baccarat'?'Total bet':game==='blackjack'?'Wager':'Ante';
const numbered=n=>'#'+String(n).padStart(2,'0');
function houseFigures(t,canManage){
 const stat=(label,value,style='')=>'<div><dt>'+label+'</dt><dd class="'+style+'">'+value+'</dd></div>';
 const rate=t.stakeCents?fmt(100*t.houseCents/t.stakeCents)+'%':'—';
 return '<dl class="room-figures">'+stat('Wagered',fmt(t.stakeCents/100))+
  stat('House net',fmt(t.houseCents/100,true),tone(t.houseCents))+
  stat('Actual / target',rate+' / '+t.targetPct+'%')+stat('Reserve · '+t.reservePct+'%',fmt(t.reserveCents/100))+
  '</dl>'+(canManage?'<button type="button" class="room-edit" data-edit="'+t.tableId+'" aria-label="Edit rates for table '+t.number+'">Edit rates</button>':'');
}
function directoryMarkup(data,created){
 const seated=data.tables.some(t=>t.mine);
 const row=t=>{
  const full=t.occupied===6,canEnter=t.mine||(!full&&!seated);
  const label=t.mine?'Resume':full?'Full':'Open';
  const control=canEnter?'<a class="room-action" aria-label="'+label+' table '+t.number+'" href="'+roomUrl(data.game,t.tableId)+'">'+label+'</a>':
   '<button class="room-action" type="button" disabled>'+label+'</button>';
  const seats=Array.from({length:6},(_,i)=>'<i'+(i<t.occupied?' class="taken"':'')+'></i>').join('');
  return '<li class="room-row'+(t.mine?' is-mine':'')+(created===t.tableId?' newly-opened':'')+(full&&!t.mine?' full':'')+'" data-room="'+t.tableId+'">'+
   '<b><span class="room-sr">Table </span>'+numbered(t.number)+'</b><strong><span class="room-sr">'+baseBet(data.game)+' </span>'+(t.min===t.max?t.min:t.min+'–'+t.max)+'</strong>'+
   '<span class="room-occupancy">'+t.occupied+' / 6<span class="room-sr"> seated</span><span aria-hidden="true">'+seats+'</span></span>'+
   control+(data.canReport?houseFigures(t,data.canManage):'')+'</li>';
 };
 const toolbar='<div class="room-toolbar"><button id="rooms-refresh" type="button"><i aria-hidden="true">↻</i>Refresh</button>'+
  (data.canManage&&data.tables.length<12?'<button id="room-new" class="room-highlight" type="button">+ New table</button>':'')+'</div>';
 const note=seated&&data.tables.length>1?'<p>Leave your current table before joining another in this game.</p>':
   !seated&&data.tables.every(t=>t.occupied===6)?'<p>All tables are full. Refresh to check for a seat.</p>':'';
 const scope=data.canReport?'<p>Results in chips for your club only, since tracking began.'+
   (data.shared?(data.canManage?' Rates apply to all clubs in the union.':' The Union Master sets the rates.'):'')+'</p>':'';
 const capacity=data.canManage&&data.tables.length===12?'<p>All 12 tables have been created.</p>':'';
 return toolbar+scope+capacity+note+'<div class="room-row room-head" aria-hidden="true"><span>Table</span><span>'+baseBet(data.game)+'</span><span>Seated</span></div>'+
  '<ul class="room-list" aria-label="Tables and seat availability">'+data.tables.map(row).join('')+'</ul>';
}
function limitField(key,label,n){
 return '<div class="room-limit"><label for="room-'+key+'">'+label+'</label>'+
  '<input id="room-'+key+'" name="'+key+'" type="number" min="1" max="25" step="1" inputmode="numeric" value="'+n+'" required>'+
  '<div class="limit-options">'+[1,5,10,25].map(v=>'<button type="button" aria-label="'+label+' '+v+'" aria-pressed="'+(n===v)+'" data-limit="'+key+'" data-value="'+v+'">'+v+'</button>').join('')+'</div></div>';
}
function editorMarkup(game,t){
 const rate=(name,title,hint)=>'<div class="room-rate"><label for="room-'+name+'">'+title+'</label>'+
  '<span><input id="room-'+name+'" name="'+name+'" type="number" inputmode="numeric" min="0" max="100" step="1" value="'+(t?.[name]??0)+'" aria-describedby="note-'+name+'" required>%</span>'+
  '<p id="note-'+name+'">'+hint+'</p></div>';
 const limits='<fieldset><legend>'+baseBet(game)+' limits · 1–25 chips</legend>'+
  '<div class="limits-grid">'+limitField('min','Minimum',1)+limitField('max','Maximum',25)+'</div></fieldset>';
 return '<form id="room-editor" novalidate><h3 tabindex="-1">'+(t?'Edit rates · Table '+numbered(t.number):'New table')+'</h3>'+
  (t?'':limits)+rate('targetPct','House target','House net as a share of wagers. A benchmark only, not a guaranteed result.')+
  rate('reservePct','Bonus reserve','Share of positive house net earmarked for bonuses. No automatic payouts.')+
  '<div class="room-footer"><small id="room-error" role="alert"></small><button type="button" id="room-back">Cancel</button>'+
  '<button class="room-highlight" type="submit">'+(t?'Save rates':'Create table')+'</button></div></form>';
}
function bindDirectory(gate){
 const dialog=$('#casino-rooms');
 let generation=0,game='',model=null,loading=false,lastAttempt,editing;
 function showList(changed,updated){
  editing=null;
  $('#room-body').innerHTML=directoryMarkup(model,changed);
  if(changed){
   const t=model.tables.find(t=>t.tableId===changed);
   $('#room-message').textContent='Table '+numbered(t.number)+(updated?' updated.':' created.');
   const row=dialog.querySelector('.newly-opened');
   const status=document.createElement('span');status.className='room-complete';
   status.textContent=updated?'Updated':'Created';row.querySelector('b').append(status);
   row.scrollIntoView({block:'nearest'});row.querySelector(updated?'.room-edit':'a')?.focus({preventScroll:true});
  }
 }
 async function request(fields){
  if(loading||!dialog.open)return;
  const token=++generation,saving=!!fields,updating=!!fields?.tableId;
  const active=()=>dialog.open&&dialog.isConnected&&generation===token;
  loading=true;
  const message=$('#room-message'),body=$('#room-body');
  const params={clubId,game,op:updating?'updateTable':saving?'createTable':'tables'};
  try{
   if(saving){
    const signature=JSON.stringify([game,fields]);
    if(lastAttempt?.signature!==signature)lastAttempt={signature,id:crypto.randomUUID()};
    Object.assign(params,fields,{requestId:lastAttempt.id});
    for(const node of body.querySelectorAll('button,input'))node.disabled=true;
   }else{model=null;body.replaceChildren()}
   message.textContent=updating?'Saving rates…':saving?'Creating table…':'Loading tables…';
   const reply=await call('pkCasinoBetaGate',params);
   if(!active())return;
   const changed=saving&&(fields.tableId||reply?.createdTableId);
   if(!validDirectory(reply,game,gate)||saving&&!reply.tables.some(t=>t.tableId===changed))throw Error('Unexpected table list.');
   model=reply;message.textContent='';
   if(saving)lastAttempt=null;
   showList(changed,updating);
  }catch(e){
   if(!active())return;
   if(saving){
    message.textContent='';
    const code=String(e?.code||'').replace(/^functions\//,'');
    const notices={'permission-denied':'Only the host owner can manage tables.','resource-exhausted':'All table slots are in use.','invalid-argument':'Check the table settings and try again.'};
    $('#room-error').textContent=Object.hasOwn(notices,code)?notices[code]:'Change not confirmed. Retry or refresh the table list.';
    for(const node of body.querySelectorAll('button,input'))node.disabled=false;
    $('#room-error').scrollIntoView?.({block:'nearest'});
   }else{
    message.textContent='Could not load tables.';
    body.innerHTML='<button id="rooms-refresh" type="button">Try again</button>';
   }
  }finally{if(active())loading=false}
 }
 function open(selected){
  if(!sharedGames.includes(selected)||dialog.open)return;
  game=selected;model=null;loading=false;
  dialog.dataset.game=game;
  dialog.innerHTML='<div class="room-cover"><i class="cover-frame art-'+game+'" aria-hidden="true"></i><h2 id="rooms-title">'+names[game]+'</h2>'+
   '<button type="button" id="rooms-close" aria-label="Close table list" autofocus>×</button></div>'+
   '<div class="room-scroll"><div role="status" id="room-message"></div><div id="room-body"></div></div>';
  dialog.showModal();
  request();
 }
 dialog.addEventListener('close',()=>{if(!dialog.open){generation++;model=null;editing=null;dialog.replaceChildren();delete dialog.dataset.game}});
 dialog.addEventListener('click',e=>{
  if(e.target===dialog){
   const r=dialog.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
   return;
  }
  const b=e.target.closest('button');
  if(!b)return;
  if(b.id==='rooms-close'){dialog.close();return}
  if(loading)return;
  if(b.id==='rooms-refresh'){request();return}
  if(!model?.canManage)return;
  if(b.id==='room-new'||b.dataset.edit){
   editing=b.dataset.edit?model.tables.find(t=>t.tableId===b.dataset.edit):null;
   if(b.dataset.edit&&!editing)return;
   $('#room-message').textContent='';
   $('#room-body').innerHTML=editorMarkup(game,editing);
   dialog.querySelector('.room-scroll').scrollTop=0;
   dialog.querySelector('h3').focus({preventScroll:true});
  }else if(b.id==='room-back'){
   const selector=editing?'[data-edit="'+editing.tableId+'"]':'#room-new';
   showList();dialog.querySelector(selector)?.focus();
  }else if(b.dataset.limit){
   const input=$('#room-'+b.dataset.limit);
   input.value=b.dataset.value;
   input.dispatchEvent(new Event('input',{bubbles:true}));
  }
 });
 dialog.addEventListener('input',e=>{
  $('#room-error').textContent='';
  for(const b of dialog.querySelectorAll('[data-limit]'))if(b.dataset.limit===e.target.name)b.setAttribute('aria-pressed',String(e.target.value===b.dataset.value));
 });
 function showIssue(field){
  const error=$('#room-error'),group=field.closest('fieldset,.room-rate');
  group.before(error);
  field.focus({preventScroll:true});
  error.scrollIntoView?.({block:'start'});
 }
 dialog.addEventListener('submit',e=>{
  e.preventDefault();
  if(loading||!model?.canManage||e.target.id!=='room-editor')return;
  const lo=$('#room-min'),hi=$('#room-max');
  const value=input=>/^\d{1,3}$/.test(input?.value)?Number(input.value):NaN;
  const min=value(lo),max=value(hi);
  if(!editing&&!validLimits(min,max)){
   $('#room-error').textContent='Use whole chips from 1 to 25. Minimum cannot exceed maximum.';
   showIssue(validLimits(min,min)?hi:lo);return;
  }
  const targetPct=value($('#room-targetPct')),reservePct=value($('#room-reservePct'));
  if(!validRate(targetPct)||!validRate(reservePct)){
   $('#room-error').textContent='Use whole percentages from 0 to 100.';
   showIssue($(validRate(targetPct)?'#room-reservePct':'#room-targetPct'));return;
  }
  $('#room-error').textContent='';
  dialog.querySelector('.room-footer').prepend($('#room-error'));
  request({...(editing?{tableId:editing.tableId}:{min,max}),targetPct,reservePct});
 });
 $('.casino-grid').addEventListener('click',e=>{
  const tile=e.target.closest('a[data-game]');
  if(!tile||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey)return;
  e.preventDefault();open(tile.dataset.game);
 });
 const requested=new URL(location.href).searchParams.get('tables');
 if(requested)open(requested);
}

function lobby(g){
 if(g?.accepted!==true||g.enabled!==true||g.clubId!==clubId||g.balanceMode!=='isolated')throw Error('Access unavailable');
 const code=typeof g.clubCode==='string'&&/^\d{6}$/.test(g.clubCode)?' '+g.clubCode:'';
 const mode=g.shared===true?'Shared tables':'Club tables';
 const report=g.canReport===true,listing=g.tablesVersion===1;
 const strip='<div class="casino-club"><div class="casino-club-source"><strong>Club<b>'+code+'</b></strong><span>'+mode+'</span></div>'+
  (report?'<button type="button" id="club-report-toggle" aria-expanded="false" aria-controls="club-report">Club report</button>':'')+'</div>'+
  (report?'<section id="club-report" aria-label="Club report in chips" aria-live="polite" hidden></section>':'');
 const games=sharedGames.map(game=>{
   const url=(listing?'index.html':'table.html')+'?club='+encodeURIComponent(clubId)+(listing?'&tables=':'&game=')+game;
   const name=names[game];
   return '<a class="casino-game" data-game="'+game+'" href="'+url+'" aria-label="'+(listing?'Choose a table: ':'Enter table: ')+name+'">'+
     '<i class="cover-frame art-'+game+'" aria-hidden="true"></i>'+
     '<div class="game-label"><h2>'+name+'</h2><span class="game-play" aria-hidden="true"></span></div></a>';
 });
 $('#casino-lobby').innerHTML=strip+resumeMarkup(listing)+'<nav class="casino-grid" aria-label="Casino games">'+games.join('')+'</nav>'+(listing?'<dialog id="casino-rooms" aria-labelledby="rooms-title"></dialog>':'');
 if(listing)bindDirectory(g);
 if(report)bindReport();
}
// Four milestones: document, modules, session, and club status.
// No timer, progress polling, or extra gate request is needed.
function entranceProgress(n){
 const arrival=$('#casino-arrival');
 if(!arrival)return;
 arrival.style.setProperty('--advance',n+'%');
 arrival.querySelector('.arrival-meter').setAttribute('aria-valuenow',String(n));
 arrival.querySelector('.arrival-number').textContent=n+'%';
}
function finishArrival(){
 const arrival=$('#casino-arrival');
 if(!arrival)return;
 // Don't obscure a consent or error message. On success, let the meter
 // finish over the already interactive lobby and then fade it away.
 if(!$('.casino-grid')||document.querySelector('dialog[open]')||
    document.hidden||!arrival.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
  arrival.remove();return;
 }
 arrival.classList.add('arrived');
 arrival.inert=true;
 const done=()=>arrival.remove();
 arrival.animate([{opacity:1},{opacity:1,offset:.46},{opacity:0}],
  {duration:300,easing:'linear',fill:'forwards'}).finished.then(done,done);
}
async function initialize(){
 entranceProgress(50);
 try{
  if(!await currentUser()||!clubId){$('#casino-lobby').innerHTML='<p>Sign in through POKERTEN and enter Casino from your club.</p><a href="../">Return to POKERTEN</a>';return}
  entranceProgress(75);
  const g=await call('pkCasinoBetaGate',{clubId,op:'status'});
  if(g?.enabled!==true||g.clubId!==clubId||g.balanceMode!=='isolated')throw Error('Access unavailable');
  entranceProgress(100);
  if(g.accepted!==true){
   $('#casino-lobby').textContent='';const modal=$('#casino-consent'),box=$('#casino-agree');
   modal.addEventListener('cancel',e=>e.preventDefault());modal.showModal();
   box.addEventListener('change',async()=>{if(!box.checked)return;box.disabled=true;$('#consent-status').textContent='Saving confirmation…';
    try{const accepted=await call('pkCasinoBetaGate',{clubId,op:'accept',accepted:true});lobby(accepted);modal.close()}
    catch(e){box.disabled=false;box.checked=false;$('#consent-status').textContent='Could not save the confirmation. Please try again.'}
   });return
  }
  lobby(g)
 }catch(e){$('#casino-lobby').innerHTML='<p>Casino is not available for this account.</p><a href="../">Return to POKERTEN</a>'}
 finally{finishArrival()}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('pagehide',()=>{$('#casino-lobby').textContent=''});
initialize();
