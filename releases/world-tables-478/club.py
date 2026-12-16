from adapt import sub
def fast(lobby,table,index,html,css):
 lobby=sub(lobby,"e.preventDefault();open(tile.dataset.game);","""e.preventDefault();
  if(tile.dataset.manage){open(tile.dataset.game);return}
  if(document.querySelector('.casino-game[aria-busy=true]'))return;
  const kind=tile.dataset.game;
  if(!sharedGames.includes(kind))return;
  tile.setAttribute('aria-busy','true');
  const message=document.getElementById('quick-message');
  message.textContent='Entering '+names[kind]+'…';
  try{
   const user=await currentUser();
   const response=await call('pkCasinoBetaGate',{clubId,game:kind,op:'tables'});
   if(!user||!validDirectory(response,kind,gate))throw Error();
   if(!tile.isConnected||document.hidden)return;
   const rows=response.tables;
   const target=rows.find(t=>t.mine)||rows.filter(t=>t.occupied<6).sort((a,b)=>a.occupied-b.occupied||b.max-a.max||a.min-b.min||a.number-b.number)[0];
   if(!target){message.textContent='All club tables are full. Tap the game to retry.';return}
   const url=roomUrl(kind,target.tableId);
   const ticket=crypto.randomUUID();
   sessionStorage.setItem('pt-direct-seat',JSON.stringify({ticket,created:Date.now(),uid:user.uid,clubId,game:kind,tableId:target.tableId,resume:target.mine}));
   location.assign(url+'&entry='+ticket)
  }catch{message.textContent='Could not enter the game. Tap to try again.'}
  finally{tile.removeAttribute('aria-busy')}""".replace('e.preventDefault();','e.preventDefault();'))
 lobby=sub(lobby,"addEventListener('click',e=>{\n  const tile=", "addEventListener('click',async e=>{\n  const tile=")
 lobby=sub(lobby,"(listing?'Choose a table: ':'Enter table: ')","'Enter table: '")
 lobby=sub(lobby,"strip+resumeMarkup(listing)", """strip+(listing?'<div id="quick-message" role="status" style="font-size:13px;text-align:center;color:#ffdf9a;padding:5px">Auto-seat · 2,000 club chips to sit · Base up to 25</div>':'')+resumeMarkup(listing)""")
 lobby=sub(lobby,"if(listing)bindDirectory(g);","""if(listing){
  bindDirectory(g);
  if(report){
   const admin=document.createElement('details');
   admin.innerHTML='<summary>Manage tables</summary>'+sharedGames.map(k=>'<button type="button" data-manage="'+k+'">'+names[k]+'</button>').join('');
   admin.addEventListener('click',e=>{const k=e.target.dataset.manage;if(sharedGames.includes(k))window.location.assign('index.html?club='+encodeURIComponent(clubId)+'&tables='+k)});
   $('#casino-lobby').append(admin)
  }
 }""")
 table=sub(table,"if(!await currentUser()||!clubId)","const user=await currentUser();if(!user||!clubId)")
 table=sub(table,"enabled=true;await transact({type:'tick'},true);setInterval(updateClock,150);","""let entry=null;
  try{
   const saved=JSON.parse(sessionStorage.getItem('pt-direct-seat'));
   if(saved&&saved.ticket===new URL(location.href).searchParams.get('entry')){
    sessionStorage.removeItem('pt-direct-seat');
    if(saved.uid===user.uid&&saved.clubId===clubId&&saved.game===game&&saved.tableId===tableId&&!saved.resume&&Date.now()-saved.created>=0&&Date.now()-saved.created<60000)entry=saved;
   }
  }catch{}
  const app=$('#shared-app');
  if(entry){app.inert=true;app.style.visibility='hidden';$('#shared-toast').textContent='Taking your seat…'}
  enabled=true;
  try{
   const ok=await transact({type:'tick'},true);
   if(ok&&entry&&!view&&!pendingMove&&enabled&&!document.hidden&&table.max<=25&&wallet>=2000){
    const seat=[3,4,2,5,1,6].find(i=>!room.players.some(p=>p.seat===i))||(betweenHands()&&room.players.find(p=>p.virtual)?.seat);
    if(seat)await transact({type:'join',seat});
   }
   if(ok&&entry&&!view&&wallet<2000)notify('You need 2,000 club chips to sit.');
  }finally{
   if(entry){app.inert=false;app.style.visibility='';if($('#shared-toast').textContent==='Taking your seat…')$('#shared-toast').textContent=''}
   setInterval(updateClock,150)
  }""")
 index=sub(index,'lobby.js?v=477','lobby.js?v=47811').replace('casino-lobby.css?v=477','casino-lobby.css?v=47811')
 html=sub(html,'table.js?v=477','table.js?v=47811')
 css=css.replace('url("floor.webp")','url("entrance-476.webp")')
 return {'casino/'+k:s.encode() for k,s in [('index.html',index),('table.html',html),('table.js',table),('lobby.js',lobby),('casino-lobby.css',css)]}
