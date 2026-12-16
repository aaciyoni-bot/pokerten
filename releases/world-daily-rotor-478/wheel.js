// The rotor is cached in local coordinates. Ball and spindle stay in world space.
function WorldDailyWheel({preview,claim,close}){
 const h=wH,box=React.useRef(),surface=React.useRef(),app=React.useRef(),locked=React.useRef(false);
 const [stage,set]=React.useState('idle'),[sound,toggle]=React.useState(true),[reward,win]=React.useState(null);
 const busy=stage==='checking'||stage==='playing',done=stage==='done',failed=stage==='error';
 React.useLayoutEffect(()=>{
  const focus=document.activeElement,engine=worldRotor(surface.current);
  app.current=engine;box.current.focus({preventScroll:true});
  return ()=>{app.current=null;engine.dispose();focus?.focus?.({preventScroll:true})}
 },[]);
 async function start(){
  if(locked.current)return;
  locked.current=true;set('checking');
  const engine=app.current;engine.enable(sound);
  try{
   const amount=preview?wPrizes[0]:await claim('spin');
   if(engine!==app.current)return;
   if(!wPrizes.includes(amount))throw Error('Unlisted prize');
   set('playing');
   engine.play(amount,()=>{win(amount);set('done')});
  }catch{if(engine===app.current)set('error')}
 }
 function keys(e){
  if(e.key==='Escape'){e.stopPropagation();if(!busy)close()}
  if(e.key==='Tab'){
   e.preventDefault();const a=[...box.current.querySelectorAll('button:enabled')];
   a[(a.indexOf(document.activeElement)+(e.shiftKey?-1:1)+a.length)%a.length]?.focus()
  }
 }
 return h('div',{className:'wb-shade'},h('section',{className:'wr19',dir:'ltr',ref:box,role:'dialog','aria-modal':true,'aria-label':'Daily spin',tabIndex:-1,'data-stage':stage,onKeyDown:keys},
  h('div',{className:'wr19-head'},h('button',{'aria-label':'Sound','aria-pressed':sound,onClick:()=>{app.current.enable(!sound);toggle(!sound)}},h('svg',{width:21,height:21,viewBox:'0 0 24 24',fill:'currentColor'},h('path',{d:'M2 9H6L12 4V20L6 15H2Z'}),h('path',{fill:'none',stroke:'currentColor',strokeWidth:2,d:sound?'M15 8Q19 12 15 16M18 5Q25 12 18 19':'M15 9L22 16M22 9L15 16'}))),
   h('strong',null,'Daily spin'),h('button',{'aria-label':'Close',disabled:busy,onClick:close},'×')),
  h('canvas',{width:1008,height:648,ref:surface,role:'img','aria-label':'WORLD prizes: '+wPrizes.map(wFormat).join(', ')}),
  h('div',{role:'status'},done?(preview?'Preview · ': '+')+wFormat(reward)+(preview?' WORLD':' WORLD chips added'):failed?'Check your WORLD balance before retrying.':busy?(stage==='checking'?'Checking…':'Spinning…'):h(React.Fragment,null,h('span',null,wFormat(wPrizes[0])+'–'+wFormat(wPrizes.at(-2))+' WORLD'),h('b',null,wFormat(wPrizes.at(-1))+' JACKPOT'))),
  h('button',{className:'wr19-go',disabled:busy,onClick:done||failed?close:start},done?'Done':failed?'Close':preview?'Try spin':'Spin'),
  preview&&h('small',null,'Preview only · No chips awarded')))
}
function worldRotor(canvas){
 const tau=2*Math.PI,top=-tau/4,tilt=.61,fmt=n=>n.toLocaleString('en-US');
 const slots=[wPrizes.at(-1),...Array.from({length:20},(_,i)=>wPrizes[i%5])],step=tau/slots.length;
 const ctx=canvas.getContext('2d'),disc=document.createElement('canvas');
 disc.width=disc.height=840;let g=disc.getContext('2d');g.translate(420,420);g.scale(1.2,1.2);
 function grad(c,...colors){colors.forEach((x,i)=>c.addColorStop(i/(colors.length-1),x));return c}
 const metal=(r,...cs)=>grad(g.createLinearGradient(-r,-r,r,r),...cs);
 const gold=r=>metal(r,'#74431e','#f2cb8c','#764624','#ffc887','#8b522c','#ffe1a5','#563016');
 const ring=(r,color,y=0)=>{g.beginPath();g.arc(0,y,r,0,tau);g.fillStyle=color;g.fill()};
 function sector(i,r,R,color,offset=0,half=step/2){
  const a=top+i*step+offset;g.beginPath();g.arc(0,0,R,a-half,a+half);g.arc(0,0,r,a+half,a-half,true);g.closePath();g.fillStyle=color;g.fill()
 }
 ring(344,gold(344));ring(341,'#160c08');
 slots.forEach((n,i)=>{
  const c=i===0?'#166343':i%2?'#831e27':'#17171b';
  sector(i,231,339,c);sector(i,232,268,'#10060485');
  sector(i,266,268,'#e9c997bf');sector(i,231,340,'#deb782',-step/2,.002);
  sector(i,231,267,'#130801',-step/2+.01,.01);sector(i,231,267,'#ffd999',-step/2,.007);
 });
 ring(233,gold(233));ring(227,grad(g.createRadialGradient(-18,-23,7,0,0,228),'#260e09','#180c09','#4f2419','#603627','#351807'));
 for(let i=0;i<145;i++){g.beginPath();g.ellipse(0,0,72+i,71+i,.04*i,0,tau);g.strokeStyle=i%3?'#ffb17409':'#0b01021c';g.stroke()}
 ring(70,'#120805');ring(60,gold(60));ring(52,'#45291c');ring(44,gold(44));ring(36,'#20110b');
 const base=document.createElement('canvas');base.width=1008;base.height=648;
 function plane(c){c.scale(1.2,1.2);c.translate(420,255);c.scale(1,tilt)}
 g=base.getContext('2d');plane(g);
 g.shadowColor='#000';g.shadowBlur=22;ring(392,'#120806',58);g.shadowBlur=0;
 const timber=metal(400,'#210d07','#835035','#411c0c','#a6653e','#3a180b','#120705');
 for(let i=55;i>=0;i--)ring(400,i===45||i===19?gold(400):i%10===0?'#2b120a':timber,i);
 ring(398,gold(398));ring(394,timber);ring(385,gold(385));ring(382,'#240d06');
 ring(379,grad(g.createRadialGradient(0,0,342,0,0,380),'#241008','#aa7048','#60341e','#371809','#100806'));
 for(let i=0;i<8;i++){g.save();g.rotate(i*tau/8);g.translate(352,0);g.rotate(.78);g.fillStyle=gold(7);g.fillRect(-6,-5,12,10);g.restore()}
 ring(346,gold(346));g=ctx;
 function draw(rot,angle,r,z,won=-1){
  g.clearRect(0,0,1008,648);g.drawImage(base,0,0);g.save();plane(g);
  g.save();g.rotate(rot);g.drawImage(disc,-350,-350,700,700);g.restore();
  if(won>=0){g.shadowColor='#ffc854';g.shadowBlur=14;sector(won,231,341,'#ffdd88');g.shadowBlur=0;sector(won,235,337,'#976022',0,step/2-.012)}
  slots.forEach((n,i)=>{
   const a=top+i*step+rot;
   g.save();g.rotate(a);g.translate(303,0);if(Math.cos(a)<0)g.rotate(Math.PI);
   g.textAlign='center';g.textBaseline='middle';g.font='bold 25px Arial';g.fillStyle='#fff6e8';g.fillText(fmt(n),0,0,65);g.restore()
  });
  const x=Math.cos(angle)*r,y=Math.sin(angle)*r;
  g.save();g.translate(x+3,y+4);ring(14,'#0008');g.restore();g.restore();
  g.save();g.translate(504,306);g.scale(1.2,1.2);
  g.beginPath();g.moveTo(-28,0);g.quadraticCurveTo(-14,-12,-11,-76);g.lineTo(11,-76);g.quadraticCurveTo(14,-12,28,0);g.ellipse(0,0,28,13,0,0,Math.PI);g.fillStyle=grad(g.createLinearGradient(-23,0,23,0),'#653412','#ffe5ac','#b6783d','#5b3012','#f1bf7e');g.fill();
  const pearl=(y,r,...cs)=>ring(r,grad(g.createRadialGradient(-r*.35,y-r*.45,1,0,y,r),...cs),y);
  pearl(-76,17,'#fffad3','#cf9c58','#76411e');
  g.beginPath();g.moveTo(-15,-253);g.lineTo(15,-253);g.lineTo(0,-224);g.fillStyle='#f5d8a4';g.fill();
  g.translate(x,y*tilt-z);pearl(0,12,'#fff','#ffefc9','#917255');g.restore();
  if(won>=0){canvas.dataset.winner=slots[won];canvas.dataset.pocket=won}
 }
 draw(0,top-.33,365,0);
 let audio,master,roll,frame,muted;
 function enable(on){
  muted=!on;
  try{
   if(!audio&&on){audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.connect(audio.destination)}
   if(master){master.gain.value=on?1:0;if(on)audio.resume().catch(()=>{})}
  }catch{master=null}
 }
 function noise(length,frequency,level,loop){
  const src=audio.createBufferSource(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  src.buffer=audio.createBuffer(1,Math.ceil(length*audio.sampleRate),audio.sampleRate);
  const samples=src.buffer.getChannelData(0);
  for(let j=0;j<samples.length;j++)samples[j]=(Math.random()*2-1)*(.82+.18*Math.sin(j*.035));
  filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.85;gain.gain.value=level;
  src.loop=loop;src.connect(filter).connect(gain).connect(master);src.start();
  return {src,gain:gain.gain,hz:filter.frequency}
 }
 function tap(pitch,level){
  if(!master||muted||document.hidden)return;
  const t=audio.currentTime,b=noise(.075,pitch*3,level,false);
  b.gain.setValueAtTime(level,t);b.gain.exponentialRampToValueAtTime(.0001,t+.066);
  for(const f of [pitch,pitch*2.13]){
   const o=audio.createOscillator(),v=audio.createGain();o.frequency.value=f;
   v.gain.setValueAtTime(level*(f===pitch?.26:.09),t);v.gain.exponentialRampToValueAtTime(.0001,t+.05);
   o.connect(v).connect(master);o.start();o.stop(t+.055)
  }
 }
 function play(amount,finish){
  const target=slots.indexOf(amount);if(target<0)throw Error('Invalid pocket');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration=reduced?450:7200,start=performance.now(),travel=9*tau-.33-target*step;
  // Crossing times are derived from the same relative angular displacement as the renderer.
  const contacts=[5.5,4.5,3.5,2.5,1.5,.5,0].map(n=>1-(n*step/travel)**(1/2.4));
  let hit=0;
  function animate(now){
   const t=Math.min(1,Math.max(0,(now-start)/duration));
   const rot=(3*tau-target*step)*(1-(1-t)**2.8);
   const angle=rot+top+target*step-9*tau+travel*(1-t)**2.4;
   const fall=Math.max(0,Math.min(1,(t-.59)/(contacts[0]-.59)));
   let r=365-115*fall*fall*(3-2*fall),z=0;
   while(hit<contacts.length&&t>=contacts[hit]){
    if(hit===6)tap(530,.6);
    else if(!reduced&&t-contacts[hit]<.045)tap(1220-hit*97,.44-hit*.036);
    hit++
   }
   if(hit>0&&hit<7){
    const u=(t-contacts[hit-1])/(contacts[hit]-contacts[hit-1]);
    z=(22-hit*3.2)*4*u*(1-u);r+=(8-hit)*Math.sin(Math.PI*u)*(hit%2?1:-1)
   }
   if(!reduced&&master&&!roll&&t<contacts[0])roll=noise(.87,1600,0,true);
   if(roll){
    const speed=Math.max(0,1-t/contacts[0]);
    roll.gain.setTargetAtTime(document.hidden?0:.32*speed**1.2,audio.currentTime,.035);
    roll.hz.setTargetAtTime(370+1300*speed,audio.currentTime,.05);
    roll.src.playbackRate.value=.55+.6*speed
   }
   if(t<1){if(!reduced)draw(rot,angle,r,z);frame=requestAnimationFrame(animate);return}
   if(roll){roll.src.stop();roll=null}
   draw(rot,angle,r,z,target);finish()
  }
  frame=requestAnimationFrame(animate)
 }
 return {enable,play,dispose(){cancelAnimationFrame(frame);roll?.src.stop();audio?.close().catch(()=>{})}}
}
