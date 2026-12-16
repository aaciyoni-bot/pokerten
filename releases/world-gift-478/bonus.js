const bonusImage=n=>'assets/world-bonus-'+n+'.webp';
function WFoil({reveal}){
 const ref=React.useRef(null),last=React.useRef(null);
 React.useLayoutEffect(()=>{
  const c=ref.current,g=c.getContext('2d'),img=new Image();
  img.onload=()=>{if(!last.current&&!c.dataset.touched)g.drawImage(img,37,455,790,518,0,0,790,518)};
  img.src=bonusImage(86);
  if(img.complete&&img.naturalWidth)img.onload();
  return()=>{img.onload=null}
 },[]);
 function rub(e){
  const c=ref.current;
  if(!c.hasPointerCapture(e.pointerId))return;
  const g=c.getContext('2d'),b=c.getBoundingClientRect(),x=(e.clientX-b.left)*790/b.width,y=(e.clientY-b.top)*518/b.height;
  c.dataset.touched='yes';g.globalCompositeOperation='destination-out';g.lineWidth=67;g.lineCap='round';
  g.beginPath();g.moveTo(last.current?.x??x,last.current?.y??y);g.lineTo(x+.2,y+.2);g.stroke();last.current={x,y};
  const data=g.getImageData(0,0,790,518).data;let count=0,cleared=0;
  for(let i=210;i<610;i+=8)for(let k=-43;k<=43;k+=8){
   const j=Math.round(282-(i-410)*.17+k);count++;if(data[(j*790+i)*4+3]<80)cleared++;
  }
  if(cleared/count>.48)reveal()
 }
 return wH('canvas',{ref,width:790,height:518,'aria-label':'Rub to reveal',onPointerDown:e=>{last.current=null;e.currentTarget.setPointerCapture(e.pointerId);rub(e)},onPointerMove:rub,onLostPointerCapture:()=>last.current=null})
}
function WorldGiftBurst({reward,preview}){
 const root=React.useRef(null);
 React.useLayoutEffect(()=>{
  const layer=root.current;
  if(!layer?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const width=layer.getBoundingClientRect().width;
  const tracks=[];
  const paths=[[-.38,.26], [.34,.22],[-.19,.34],[.14,.31],[-.33,.17],[.38,.32],[-.07,.28],[.25,.38],[-.3,.36],[.34,.16],[-.38,.22],[.08,.33]];
  Array.from(layer.querySelectorAll('i')).forEach((el,i)=>{
   const [dx,height]=paths[i],sign=dx<0?-1:1;
   const duration=2*Math.sqrt(2*height/2.35);
   const frames=Array.from({length:49},(_,j)=>{
    const t=j/48,x=dx*(.11+.89*t),y=4*height*t*(t-1)+.17*t*t;
    const scale=(.64+.52*Math.sin(t*Math.PI))*(i%3===0?.84:1);
    return {offset:t,opacity:Math.min(1,t*10,(1-t)*5),transform:'translate3d('+width*x+'px,'+width*y+'px,0) rotateZ('+sign*(t*305+i*37)+'deg) rotateX('+(t*540+i*29)+'deg) scale('+scale+')'}
   });
   tracks.push(el.animate(frames,{duration:duration*1000,delay:360+i*53,fill:'both'}))
  });
  tracks.push(layer.querySelector('b').animate([
   {opacity:0,transform:'translateY(0) scale(.62)'},
   {offset:.23,opacity:1,transform:'translateY(-14cqw) scale(1.08)'},
   {offset:.38,opacity:1,transform:'translateY(-16cqw) scale(1)'},
   {offset:.82,opacity:1,transform:'translateY(-18cqw) scale(1)'},
   {opacity:0,transform:'translateY(-21cqw) scale(.98)'}
  ],{duration:1610,delay:495,fill:'both',easing:'ease-out'}));
  return()=>tracks.forEach(t=>t.cancel())
 },[]);
 return wH('div',{className:'wb-burst',ref:root,'aria-hidden':true},Array.from({length:12},(_,i)=>wH('i',{key:i})),wH('b',null,(preview?'Demo ':'+')+wFormat(reward)))
}
function WBonus({kind,preview,claim,close}){
 const h=wH,[stage,step]=React.useState('idle'),[reward,win]=React.useState(0);
 const lock=React.useRef(false),timer=React.useRef(),alive=React.useRef(true),box=React.useRef(null);
 const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const done=stage==='done',scratch=kind==='scratch',spin=kind==='spin',rub=stage==='rub',busy=['wait','playing'].includes(stage);
 const idle=stage==='idle',error=stage==='error';
 React.useLayoutEffect(()=>{
  const original=document.activeElement;alive.current=true;box.current.focus({preventScroll:true});
  for(const i of spin?[85,91]:scratch?[86,92]:[88,84]){const image=new Image();image.src=bonusImage(i)}
  return()=>{alive.current=false;clearTimeout(timer.current);original?.focus?.({preventScroll:true})}
 },[]);
 async function run(){
  if(lock.current)return;lock.current=true;step('wait');
  try{
   const n=preview?({daily:1000,spin:500,scratch:1500})[kind]:await claim(kind);
   if(!alive.current)return;
   if(!n||spin&&!wPrizes.includes(n))throw Error();
   win(n);
   if(scratch){step('rub');return}
   step('playing');timer.current=setTimeout(()=>step('done'),motion?(spin?3890:2210):60);
  }catch{if(alive.current)step('error')}
 }
 const label=spin?(preview?'TRY SPIN':'SPIN'):scratch?'START SCRATCHING':'OPEN GIFT';
 const result=preview?'Result: '+wFormat(reward):wFormat(reward)+' WORLD chips added';
 const status=done?result:error?'Check your WORLD balance before retrying.':rub?'Rub the silver strip to reveal':stage==='wait'?'Checking…':stage==='playing'?(spin?'Spinning…':'Opening…'):preview?'':'Free WORLD chips';
 const hide=()=>{if(!busy)close()};
 function keys(e){
  if(e.key==='Escape'){e.stopPropagation();hide()}
  if(e.key==='Tab'){e.preventDefault();const a=box.current.querySelectorAll('button:enabled');if(a.length)a[document.activeElement===a[0]?a.length-1:0].focus()}
 }
 const art=spin?85:scratch?86:88;
 return h('div',{className:'wb-shade'},h('section',{role:'dialog',ref:box,tabIndex:-1,onKeyDown:keys,'aria-modal':true,'aria-label':wLabels[kind],className:'wb-panel '+kind,dir:'ltr','data-stage':stage},
  h('div',{className:'wb-art','aria-hidden':true,style:{backgroundImage:'url('+bonusImage(art)+')'}}),
  !spin&&h('div',{className:'wb-open','aria-hidden':true,style:{backgroundImage:'url('+bonusImage(scratch?92:84)+')'}}),
  spin&&h('div',{className:'wb-wheel',style:{'--angle':(reward?2160-wPrizes.indexOf(reward)*60:0)+'deg'},'aria-label':'Spin prizes: 500, 1K, 2.5K, 5K, 25K, 100K'},
   h('div',{className:'wb-disk'},wPrizes.map((n,i)=>h('span',{key:n,style:{transform:'rotate('+60*i+'deg) translateY(-32%) rotate('+(-60*i)+'deg)'}},h('b',null,n===2500?'2.5K':n>=1000?n/1000+'K':n)))),
   h('div',{className:'wb-center'}),h('div',{className:'wb-pointer'})),
  kind==='daily'&&stage==='playing'&&motion&&h(WorldGiftBurst,{reward,preview}),
  rub&&h(WFoil,{reveal:()=>step('done')}),
  h('div',{className:'wb-status'+(done&&!preview?' added':''),role:'status'},status),
  h('button',{type:'button',className:'wb-action',disabled:busy,onClick:idle?run:rub?()=>step('done'):hide},done?'Done':error?'Close':rub?'Reveal all':label),
  preview&&h('div',{className:'wb-preview'},'Preview only | No chips awarded'),
  h('button',{type:'button',className:'wb-x','aria-label':'Close',disabled:busy,onClick:hide})
 ))
}
