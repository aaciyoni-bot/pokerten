// Present a confirmed match payout once. Never settle or advance the game here.
function useFivePayout503(t){
 const ref=React.useRef(null), previous=React.useRef(null);
 const key=t.scope+'/'+t.id+'/'+t.match, done=t.phase==='done';
 React.useLayoutEffect(()=>{
  const table=ref.current, prior=previous.current;
  previous.current={key,done};
  if(!table)return;
  if(!done){delete table.dataset.ftAward;return}
  const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const split=t.winner===null, seats=split?[0,1]:[t.winner];
  // A revisit to an already completed game should show the result immediately.
  table.dataset.ftAward='paid';
  if(prior?.key!==key||prior.done||document.hidden||motion?.matches||
     !t.stake||!seats.every(i=>i===0||i===1)||!Element.prototype.animate)return;
  table.dataset.ftAward='pending';
  let layer,launch,sound,finish,ended=false;
  const settle=()=>{
   if(ended)return;
   ended=true;
   clearTimeout(launch);clearTimeout(sound);clearTimeout(finish);
   document.removeEventListener('visibilitychange',settle);
   window.removeEventListener('pagehide',settle);
   window.removeEventListener('resize',settle);
   motion?.removeEventListener?.('change',settle);
   layer?.remove();
   table.dataset.ftAward='paid';
  };
  const fly=()=>{
   if(document.hidden||!table.isConnected||motion?.matches)return settle();
   const pot=table.querySelector('.ft-pot .pt-chip-rack');
   const source=split?table.querySelector('.ft-split-source .pt-chip-rack'):pot;
   const origin=pot?.getBoundingClientRect();
   const targets=seats.map(i=>table.querySelector('.ft-seat[data-seat="'+i+'"] .player-pod')?.getBoundingClientRect());
   if(!source||!origin?.width||!origin.height||targets.some(b=>!b?.width||!b.height))return settle();
   layer=document.createElement('div');
   layer.className='ft-award-layer';
   layer.setAttribute('aria-hidden','true');
   table.append(layer);
   const frame=layer.getBoundingClientRect();
   if(!frame.width||!frame.height)return settle();
   const sx=layer.clientWidth/frame.width,sy=layer.clientHeight/frame.height;
   const x=b=>(b.left+b.width/2-frame.left)*sx,y=b=>(b.top+b.height/2-frame.top)*sy;
   const packets=targets.map((b,i)=>{
    // Keep the shared poker denominations. On a draw each packet is exactly one stake.
    const packet=source.cloneNode(true);
    packet.dataset.toSeat=seats[i];
    packet.style.left=x(origin)+'px';packet.style.top=y(origin)+'px';
    layer.append(packet);
    return packet;
   });
   const columns=packets.map(p=>Array.from(p.children,c=>[c,c.getBoundingClientRect()]));
   let last=0;
   targets.forEach((b,i)=>{
    const tx=x(b),ty=y(b),cols=columns[i];
    cols.forEach(([el,r],j)=>{
     const dx=tx-x(r),dy=ty-y(r), delay=j*46;
     const at=(p,s)=>'translate('+dx*p+'px,'+dy*p+'px) scale('+s+')';
     // Individual piles slide along the felt and gather at the recipient's seat.
     el.animate([{transform:at(0,1),opacity:1,easing:'cubic-bezier(.32,.04,.35,1)'},
       {transform:at(1,.92),opacity:1,offset:.85},{transform:at(1,.57),opacity:0}],
       {duration:840,delay,fill:'both'});
     last=Math.max(last,delay);
    });
    const ring=document.createElement('i');
    ring.className='ft-award-ring';
    Object.assign(ring.style,{left:tx+'px',top:ty+'px',width:b.width*sx+'px',height:b.height*sy+'px'});
    layer.append(ring);
    ring.animate([{transform:'translate(-50%,-50%) scale(.85)',opacity:0},
      {transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.28},
      {transform:'translate(-50%,-50%) scale(1.36)',opacity:0}],
      {duration:395,delay:625,fill:'both'});
   });
   table.dataset.ftAward='moving';
   sound=setTimeout(()=>{if(!document.hidden&&typeof playSnd==='function')playSnd('chip')},685);
   finish=setTimeout(settle,Math.max(1030,850+last));
  };
  // The last concealed card flips at 777 ms on a double-hidden board.
  launch=setTimeout(()=>{try{fly()}catch{settle()}},800);
  document.addEventListener('visibilitychange',settle);
  window.addEventListener('pagehide',settle);
  window.addEventListener('resize',settle);
  motion?.addEventListener?.('change',settle);
  return settle;
 },[key,done]);
 return ref;
}
