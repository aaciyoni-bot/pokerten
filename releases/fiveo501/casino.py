"""Attach an independent, read-only viewer to approved club casino lobbies."""
from pathlib import Path
import hashlib
import subprocess
import sys

BASE = {
    '437bf0b17b1f793960a1c1c634fe5e514c313b8cabac372aed0f268bb5460ffb',
    'f1070f73caa9d699478d53700dfe92b80fc256c980f27353c4e56ba86f43f2c9',
}
CSS = """
#casino-lobby .cw501-open{display:flex;align-items:center;justify-content:center;gap:6px;color:#ffe3a5;background:linear-gradient(#29231c,#12110f);border:1px solid #8d7040;border-radius:11px;padding:8px 12px;font-size:14px;min-height:40px;margin-left:auto}
#casino-lobby .cw501-open:before{content:'';width:14px;height:14px;transform:rotate(45deg);border-radius:75% 0;border:1.5px solid;background:radial-gradient(currentColor 32%,transparent 37%)}
#cw501{width:min(720px,96vw);max-width:96vw;max-height:90vh;max-height:90dvh;border-radius:20px;padding:0;background:linear-gradient(150deg,#162732,#080d13 75%);color:#f5f6f8;border:1px solid #aa8652;box-shadow:0 15px 65px #000b;overscroll-behavior:contain}
#cw501::backdrop{background:rgba(0,5,10,.81)}
#cw501 header{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;background:#101b23;padding:10px 12px;border-bottom:1px solid #794}
#cw501 h2{margin:0 auto 0 0;font-size:17px;font-weight:650;line-height:1.3;color:#ffdf9e}
#cw501 button{min-height:44px;min-width:44px;padding:8px 12px;font-size:14px;color:#eff8ff}
#cw501 button:hover{border-color:#ebc486}
#cw501 .cw-body{padding:14px;display:grid;gap:12px;font-size:14px}
#cw501 .cw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:9px}
#cw501 .cw-grid button,#cw501 .cw-list{display:flex;align-items:center;text-align:left;min-width:0;line-height:1.3;gap:5px;padding:12px;border-radius:13px}
#cw501 .cw-list{flex-wrap:wrap;justify-content:space-between}
#cw501 .cw-grid .report-art{flex:none;width:52px}
#cw501 .cw-muted{font-size:13px;color:#bed1da;line-height:1.4}
#cw501 .cw-felt{display:grid;gap:7px;justify-items:center;padding:14px 7px;background:radial-gradient(ellipse at center,#116255,#082e2f);border:1px solid #93835d;border-radius:15px;box-shadow:inset 0 4px 22px #00191178}
#cw501 .cw-seat{background:#122634;border:1px solid #385364;padding:10px;border-radius:13px;display:grid;align-content:start;gap:7px}
#cw501 .cw-turn{border-color:#6fe5cc;background:#163e45}
#cw501 .cw-line{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:5px}
#cw501 strong{color:#ffe0a1}
#cw501 .cw-cards{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px}
#cw501 .cw-face{display:grid;place-content:center;width:29px;height:40px;font:800 15px/1.02 Arial,sans-serif;text-align:center;white-space:pre;border-radius:5px;background:#fffaf1;color:#141a26;box-shadow:0 2px 5px #01070e6e}
#cw501 .cw-red{color:#bd1635}
#cw501 .cw-down{border:2px solid #ebd6af;box-shadow:inset 0 0 0 2px #192c44,0 2px 5px #01070e6e;background:repeating-linear-gradient(45deg,#23446c,#23446c 2px,#355f8b 2px,#355f8b 4px)}
@media(max-width:440px){
 #casino-lobby .cw501-open{padding:6px 8px;font-size:13px;gap:5px}
 #casino-lobby .cw501-open:before{width:11px;height:11px}
 #cw501 .cw-body{padding:10px}
 #cw501 header{padding:7px}
 #cw501 h2{font-size:15px}
}
@media(max-width:380px){#casino-lobby .cw501-open:before{display:none}}
"""

JS = r"""
import {call,currentUser,clubId} from './api.js';
import {sharedGames} from './ui-values.js';
import '../assets/js/poker-viewer-access.js';
const root=document.querySelector('#casino-lobby');
const el=(tag,cls,text)=>{
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!==undefined)n.textContent=text;
 return n;
};
const btn=(label,run,cls='')=>{
 const n=el('button',cls,label);n.type='button';n.onclick=run;return n;
};
const scope={scope:clubId,family:'casino'};
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const amount=n=>Number.isFinite(n)&&n>=0;
const validCards=cs=>Array.isArray(cs)&&cs.length<=52&&cs.every(c=>c===null||
 (Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s)));
const check=yes=>{if(!yes)throw Error('Unavailable')};
function cards(cs){
 check(validCards(cs));
 const line=el('div','cw-cards');
 for(const c of cs){
  const face=el('span','cw-face');
  if(!c){face.classList.add('cw-down');face.setAttribute('aria-label','Face down')}
  else{
   if('♥♦'.includes(c.s))face.classList.add('cw-red');
   face.textContent=({11:'J',12:'Q',13:'K',14:'A'}[c.r]||c.r)+'\n'+c.s;
  }
  line.append(face);
 }
 return line;
}
const phase=t=>String(t.phase).replace(/-/g,' ').replace(/^./,s=>s.toUpperCase());
function validTable(t,game){
 return t?.family==='casino'&&t.game===game&&typeof t.id==='string'&&t.id.length>0&&
  natural(t.tableNumber)&&t.tableNumber>0&&t.tableNumber<=12&&natural(t.round)&&
  typeof t.phase==='string'&&/^[a-z-]{1,30}$/.test(t.phase);
}
function draw(t,privileged){
 check(t.observing===true&&t.privileged===privileged&&Array.isArray(t.seats)&&t.seats.length<=6);
 const box=el('div','cw-felt'),grid=el('div','cw-grid');
 box.append(el('strong','','Round '+fmt(t.round)+' · '+phase(t)));
 check(validCards(t.dealer)&&validCards(t.board));
 for(const [label,cs] of [['Dealer',t.dealer],['Board',t.board]]){
  if(cs.length)box.append(el('span','',label),cards(cs));
 }
 const seen=new Set();
 for(const seat of t.seats){
  check(natural(seat.index)&&seat.index<6&&!seen.has(seat.index)&&amount(seat.stack));
  seen.add(seat.index);
  const split=seat.split??[];
  check(validCards(seat.cards)&&seat.cards.length===seat.cardCount&&Array.isArray(split)&&split.length<=6);
  check(privileged||(!split.length&&(seat.shown===true||seat.cards.every(c=>c===null))));
  const active=t.turn===seat.index;
  const tile=el('div','cw-seat'+(active?' cw-turn':'')),line=el('div','cw-line');
  line.append(el('b','','Seat '+(seat.index+1)),el('strong','',fmt(seat.stack)+' chips'));
  tile.append(line);
  for(const hand of (split.length?split:[seat.cards]))if(hand.length)tile.append(cards(hand));
  const note=t.phase==='settled'&&amount(seat.won)&&seat.won>0?'Paid '+fmt(seat.won):
   seat.fold?'Folded':seat.waiting?'Waiting':active?'To act':seat.ready?'Ready':'';
  if(note)tile.append(el('span','cw-muted',note));
  grid.append(tile);
 }
 if(!seen.size)box.append(el('span','','No players at this table.'));
 return [box,grid];
}
function attach(strip,uid){
 const dialog=el('dialog'),bar=el('header'),title=el('h2'),body=el('div','cw-body');
 const launch=btn('Watch',open,'cw501-open');
 launch.setAttribute('aria-label','Watch casino tables');launch.setAttribute('aria-haspopup','dialog');
 const back=btn('‹',()=>show(selected?game:'')),close=btn('×',exit);
 back.setAttribute('aria-label','Back');close.setAttribute('aria-label','Close viewer');
 dialog.id='cw501';title.id='cw501-title';dialog.setAttribute('aria-labelledby',title.id);
 bar.append(back,title,close);dialog.append(bar,body);root.append(dialog);
 strip.querySelector('.casino-club-source').after(launch);
 const names=new Map(sharedGames.map(g=>[g,root.querySelector('.casino-grid [data-game="'+g+'"] h2')?.textContent||g]));
 let serial=0,game='',selected=null,timer,access=null,mode=false;
 const alive=()=>dialog.open&&dialog.isConnected&&!document.hidden&&window.fb?.auth?.currentUser?.uid===uid;
 function authorized(){
  const u=window.fb?.auth?.currentUser,g=window.fb?.viewerGrant;
  return !!(u?.uid===uid&&u.emailVerified===true&&g?.uid===uid&&g.email===u.email&&
    g.god===true&&Number.isFinite(g.expiresAt)&&g.expiresAt>Date.now());
 }
 function reset(){
  serial++;clearTimeout(timer);body.replaceChildren();title.textContent='';
  const old=access;access=null;old?.stop();
 }
 function exit(){if(dialog.open)dialog.close();reset()}
 dialog.addEventListener('close',()=>{if(!dialog.open)reset()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)exit()});
 window.addEventListener('pagehide',exit);
 window.addEventListener('pokerten-access-changed',()=>{
  if(access&&alive()&&game&&mode!==authorized())show(game);
 });
 function open(){
  if(dialog.open||document.hidden||!dialog.isConnected||window.fb?.auth?.currentUser?.uid!==uid)return;
  dialog.showModal();
  show('');
  access=window.PokerViewerAccess?.create({fb:window.fb,document,events:window});
  access?.refresh();
 }
 function show(chosen,id=null){
  const generation=++serial;
  clearTimeout(timer);game=chosen;selected=id;
  const priv=mode=authorized();
  const valid=()=>generation===serial&&alive()&&priv===authorized();
  back.hidden=!game;dialog.scrollTop=0;
  title.textContent=names.get(game)||'Watch casino tables';
  if(!game){
   const list=el('div','cw-grid');
   for(const [key,label] of names){
    const b=btn(label,()=>show(key));
    b.prepend(el('i','report-art art-'+key));list.append(b);
   }
   body.replaceChildren(el('span','cw-muted','Choose a game to watch without taking a seat.'),list);return;
  }
  body.replaceChildren(el('span','cw-muted','Loading…'));
  async function load(){
   if(!valid())return;
   try{
    const request={...scope,game:chosen,...(id?{action:'clubWatch',id}:{action:'clubWatchList'})};
    const r=await call(priv?'fiveOAdmin':'fiveO',request);
    if(!valid())return;
    check(r?.clubWatchVersion===1&&Number.isFinite(r.serverNow));
    if(id){
     const t=r.table;check(validTable(t,chosen)&&t.id===id);
     const contents=draw(t,priv);
     title.textContent=names.get(chosen)+' · #'+t.tableNumber;
     body.replaceChildren(...contents);
    }else{
     check(Array.isArray(r.tables)&&r.tables.length<=12);
     const rows=r.tables.map(t=>{
      check(validTable(t,chosen)&&natural(t.seats)&&t.seats<=6);
      const b=btn('',()=>show(chosen,t.id),'cw-list');
      b.append(el('strong','','Table #'+t.tableNumber),el('span','',phase(t)),el('span','cw-muted',t.seats+' / 6 seats'));
      return b;
     });
     body.replaceChildren(...(rows.length?rows:[el('span','cw-muted','No tables to watch right now.')]));
    }
    timer=setTimeout(load,id?2600:12000);
   }catch(e){
    if(!valid())return;
    body.replaceChildren(el('span','cw-muted',id?'This table is unavailable.':'Tables unavailable.'),btn('Refresh',()=>show(chosen,id)));
    if(priv&&/permission-denied|unauthenticated/.test(e?.code||''))window.dispatchEvent(new Event('pokerten-access-denied'));
   }
  }
  load();
 }
}
async function probe(){
 const strip=root.querySelector('.casino-club');
 if(!strip||!root.querySelector('.casino-grid'))return;
 observer.disconnect();
 if(strip.querySelector('.casino-club-source span')?.textContent!=='Club tables')return;
 try{
  const user=await currentUser();
  if(!user||!strip.isConnected)return;
  const r=await call('fiveO',{...scope,action:'clubWatchReady'});
  if(r?.clubWatchVersion===1&&r.ready===true&&Number.isFinite(r.serverNow)&&
     strip.isConnected&&window.fb?.auth?.currentUser?.uid===user.uid)attach(strip,user.uid);
 }catch{}
}
const observer=new MutationObserver(probe);
if(root&&clubId&&typeof window.HTMLDialogElement?.prototype?.showModal==='function'){
 observer.observe(root,{childList:true});probe();
}
"""

def patch(html):
    mark='<style id="casino-watch-501">'+CSS+'</style>'
    code='<script type="module">'+JS+'</script>'
    if html.count(mark)==1 and html.count(code)==1:
        original=html.replace(mark,'').replace(code,'')
        if hashlib.sha256(original.encode()).hexdigest() in BASE:
            return html
    if hashlib.sha256(html.encode()).hexdigest() not in BASE:
        raise ValueError('Expected verified casino/index.html for web 500 or Android 0.478.37')
    return html.replace('</head>',mark+'</head>').replace('</body>',code+'</body>')

if __name__=='__main__':
    if not sys.argv[1:]:raise SystemExit('Pass casino/index.html for each client')
    subprocess.run(['node','--input-type=module','--check','-'],input=JS,text=True,check=True)
    for name in sys.argv[1:]:
        path=Path(name)
        raw=path.read_bytes()
        out=patch(raw.decode()).encode()
        if raw!=out:path.write_bytes(out)
