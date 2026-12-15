const wGold='__COIN__';
const wPrizes=[500,1000,2500,5000,25000,100000];
const wLabels={daily:'Daily gift',spin:'Daily spin',scratch:'Scratch & Win'};
const wFormat=n=>n.toLocaleString('en-US');
const wH=React.createElement;
function WBrand(){return wH('div',{className:'wmark',dangerouslySetInnerHTML:{__html:`<div class="wlogo" role="img" aria-label="PokerTen World"><svg viewBox="0 0 48 48" width="40" height="40"><g fill="none" stroke="#62e6ff" stroke-width="1.6" transform="rotate(-18 24 24)"><circle cx="24" cy="24" r="19"/><ellipse cx="24" cy="24" rx="10" ry="19"/><path d="M5 24h38M8 14Q24 21 40 14M8 34Q24 27 40 34"/></g><path d="M24 8C21 15 11 19 11 26C11 33 19 36 23 30L20 38H28L25 30C29 36 37 33 37 26C37 19 27 15 24 8Z" stroke="#0d334b" stroke-width="1.8" fill="#f6fbff"/></svg><div><b>POKER<span>TEN</span></b><small>WORLD</small></div></div>`}})}
function WCoin({size=28}){return wH('img',{src:wGold,width:size,height:size,style:{width:size,height:size},alt:'WORLD chips'})}
function WArt({kind,angle,opened}){
 const h=wH;
 if(kind==='daily')return h('div',{className:'wg-present'+(opened?' opened':'')},h('i'),h('b'),h('em'),h('span',null,h(WCoin,{size:58})));
 if(kind==='scratch')return h('div',{className:'wg-ticket'},h('b',null,'★ WORLD ★'),h('span',null,'✦  7  7  7  ✦'),h('i',null,'SCRATCH'));
 return h('div',{className:'wg-wheel'},h('div',{className:'wg-disk',style:{transform:'rotate('+(angle||0)+'deg)'}},
 ...wPrizes.map((n,i)=>h('b',{key:n,style:{transform:'rotate('+i*60+'deg)'}},n===2500?'2.5K':n>=1000?n/1000+'K':n)),h(WCoin,{size:46})),h('i'))
}
function WFoil({reveal}){
 const ref=React.useRef(null),down=React.useRef(false),finished=React.useRef(false);
 React.useLayoutEffect(()=>{
  const c=ref.current,g=c.getContext('2d'),m=g.createLinearGradient(0,0,540,220);
  ['#7c8ea4','#f6fbff','#a3afbe','#e5f5fa','#7889a1'].forEach((s,i)=>m.addColorStop(i/4,s));
  g.fillStyle=m;g.fillRect(0,0,540,220);g.textAlign='center';g.font='bold 26px Arial';g.fillStyle='#12305140';
  for(let y=0;y<=220;y+=42)for(let x=0;x<570;x+=48)g.fillText('♠',x+y%84,y);
  g.fillStyle='#142b43';g.font='900 34px Arial';g.fillText('SCRATCH HERE',270,123);g.globalCompositeOperation='destination-out';g.lineWidth=68;g.lineCap='round';
 },[]);
 function rub(e){
  if(!down.current||finished.current)return;
  const c=ref.current,b=c.getBoundingClientRect(),g=c.getContext('2d'),x=(e.clientX-b.left)*540/b.width,y=(e.clientY-b.top)*220/b.height;
  g.beginPath();g.moveTo(down.current.x??x,down.current.y??y);g.lineTo(x+.1,y+.1);g.stroke();down.current={x,y};
  const pixels=g.getImageData(0,0,540,220).data;let clear=0;
  for(let j=3;j<pixels.length;j+=92)if(pixels[j]<80)clear++;
  if(clear>pixels.length/92*.45){finished.current=true;reveal()}
 }
 return wH('canvas',{width:540,height:220,ref,'aria-label':'Rub to reveal',onPointerDown:e=>{e.currentTarget.setPointerCapture(e.pointerId);down.current={};rub(e)},onPointerMove:rub,onPointerUp:()=>down.current=false,onPointerCancel:()=>down.current=false})
}
function WBonus({kind,preview,claim,close}){
 const h=wH,[stage,step]=React.useState('idle'),[reward,win]=React.useState(0),[angle,turn]=React.useState(0);
 const lock=React.useRef(false),timer=React.useRef(),alive=React.useRef(true);
 const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearTimeout(timer.current)}},[]);
 const done=stage==='done',scratch=kind==='scratch',spin=kind==='spin';
 async function run(){
  if(lock.current)return;lock.current=true;step('wait');
  try{
   const n=preview?({daily:1000,spin:2500,scratch:1500})[kind]:await claim(kind);
   if(!alive.current)return;
   if(!n)throw Error();
   win(n);
   if(scratch){step('rub');return}
   if(spin)turn(2160-wPrizes.indexOf(n)*60);
   step('playing');timer.current=setTimeout(()=>step('done'),motion?(spin?3940:1150):50);
  }catch{if(alive.current)step('error')}
 }
 const result=h('div',{className:'wg-win'},h(WCoin,{size:36}),'+'+wFormat(reward));
 return h('div',{className:'wg-shade'},h('section',{role:'dialog','aria-modal':true,'aria-label':wLabels[kind],className:'wg-modal',dir:'ltr'},
  h('small',null,preview?'PREVIEW · NO CHIPS AWARDED':'POKERTEN WORLD'),h('h2',null,wLabels[kind]),
  h('div',{className:'wg-stage'+(done?' won':'')},
   scratch&&reward?h('div',{className:'wg-scratch'},h('b',null,'★  WORLD  ★'),h('div',null,result,!done&&h(WFoil,{reveal:()=>step('done')})),h('small',null,'POKERTEN')):h(WArt,{kind,angle,opened:!!reward}),
   done&&Array.from({length:25},(_,i)=>h('i',{className:'wg-confetti',key:i,style:{'--i':i,'--x':(i*47%100)+'%',background:['#ffe184','#40dbff','#fe6380'][i%3]}}))),
  done&&!scratch?result:stage==='error'?h('p',null,'Check your balance before retrying.'):h('p',null,stage==='rub'?'Rub the silver panel to reveal your prize':done?(preview?'Preview only':'Added to your WORLD balance'):stage==='wait'?'Checking reward…':stage==='playing'?'Good luck!':preview?'Try the animation for free':'Free WORLD chips'),
  stage==='idle'?h('button',{className:'wg-go',onClick:run},spin?'SPIN':scratch?'START SCRATCHING':'OPEN GIFT'):stage==='rub'?h('button',{className:'wg-go',onClick:()=>step('done')},'Reveal all'):null,
  ['done','idle','error'].includes(stage)&&h('button',{className:done?'wg-go':'wg-close',onClick:close},done?'DONE':'Close')))
}
function WorldRewards477({uid,username,profile,onClubs}){
 const h=wH,[wallet,set]=React.useState(null),[error,fail]=React.useState(''),[bonus,show]=React.useState(null),[now,tick]=React.useState(Date.now),offset=React.useRef(0);
 const lock=React.useRef(false);
 async function invoke(op){
  if(!uid||window.fb?.auth?.currentUser?.uid!==uid)throw Error();
  const r=await window.fb.fx('pkWorld',{op});
  if(window.fb.auth.currentUser?.uid!==uid||!Number.isSafeInteger(r.balance)||!r.claims)throw Error();
  offset.current=r.serverNow-Date.now();tick(r.serverNow);set(r);fail('');return r
 }
 async function load(){try{await invoke('open')}catch{fail('Unable to load WORLD. Try again.')}}
 React.useEffect(()=>{load();const id=setInterval(()=>tick(Date.now()+offset.current),1000);return()=>clearInterval(id)},[uid]);
 async function claim(kind){
  if(lock.current)throw Error();lock.current=true;
  try{
   const before=await invoke('open'),after=await invoke(kind);
   const n=after.rewardAmount??(after.balance-before.balance);
   if(!after.claims[kind]||before.claims[kind]===after.claims[kind]||!(kind==='spin'?wPrizes:kind==='daily'?[1000,2000,3000,5000,7500,10000,25000]:[500,1500,5000,10000,50000,250000]).includes(n))throw Error();
   return n;
  }catch(e){await load();throw e}finally{lock.current=false}
 }
 const day=86400000;
 const buttons=wallet&&h('div',{className:'wg-trio'},...Object.entries(wLabels).map(([kind,title])=>{
  const last=wallet.claims[kind],s=last==null?0:Math.max(0,Math.ceil(((kind==='spin'?last+day:(Math.floor(last/day)+1)*day)-now)/1000));
  const clock=[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
  return h('button',{key:kind,type:'button','aria-label':title,className:s?'':'wg-hot',onClick:()=>show({kind,preview:!!s})},
   h('div',{className:'wg-mini'},h(WArt,{kind})),h('strong',null,title),h('span',null,s?clock:'READY'),s>0&&h('small',null,'Preview'))
 }));
 const header=h('header',{className:'reference-lobby-header w-header'},
  h('div',{className:'reference-lobby-masthead'},h('button',{type:'button',onClick:onClubs,'aria-label':'MY CLUBS'},'‹ My Clubs'),h(WBrand),h('button',{'aria-label':'Refresh balance',onClick:load},h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2},h('path',{d:'M20 10 A8 8 0 1 0 19 16 M20 4V10H14'})))),
  h('section',{className:'reference-club-card'},h('div',{className:'ww-profile'},h('img',{src:avatarUrl(profile||{uid}),alt:''}),h('div',null,h('strong',{dir:'auto'},username||'Player'),h('small',null,'WORLD · FREE PLAY')),h('div',{className:'ww-cash'},h(WCoin),wallet?wFormat(wallet.balance):'—')),buttons),
  error&&h('p',{role:'status'},error),!wallet&&!error&&h('p',null,'Loading WORLD…'));
 return h('div',{className:'ww-root',dir:'ltr'},
 wallet?.playVersion===1?h(WorldPlay,{uid,profile,initial:wallet,wallet,onBalance:set,header,onClubs,paused:!!bonus}):h('div',{className:'club-lobby scrollable-content aurora-bg ww-home'},header),
 bonus&&h(WBonus,{...bonus,claim,close:()=>show(null)}))
}
