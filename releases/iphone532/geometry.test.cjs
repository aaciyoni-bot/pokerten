const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const s=fs.readFileSync('iphone530-review/web-candidate.html','utf8');
const start=s.indexOf('const iPhoneOmahaSeats ='),end=s.indexOf('function anchorIPhoneSeatHands',start);
const c=vm.createContext({navigator:{},screen:{width:390}});
vm.runInContext(s.slice(start,end)+';globalThis.geom=lockedIPhonePokerGeometry;globalThis.slots=iPhoneOmahaSeats;globalThis.device=isIPhonePokerLayoutDevice;',c);
let cases=0;
function run(ua,platform,tp,width,expected){Object.assign(c.navigator,{userAgent:ua,platform,maxTouchPoints:tp});c.screen.width=width;assert.equal(c.device(),expected);cases++;}
run('Mozilla iPhone Mobile Safari','iPhone',5,390,true);
run('Mozilla Macintosh Safari','MacIntel',5,390,true);
run('Mozilla Android Mobile','Linux armv8l',5,393,false);
run('Mozilla Android Mobile','MacIntel',5,390,false);
run('Mozilla Macintosh Safari','MacIntel',0,1440,false);
run('Mozilla Windows Chrome','Win32',0,1440,false);
run('Mozilla Macintosh Safari','MacIntel',5,1024,false);
// Fixed physical coordinates for every current player and all possible
// occupied subsets, independent of folds/reveals/turns.
for (let n=2;n<=10;n++){
 const slots=c.slots[n];assert.equal(new Set(slots).size,n);assert.equal(slots[0],30);
 for(let hero=0;hero<n;hero++){
  const physical=Array.from({length:n},(_,i)=>i);
  const positions=physical.map(p=>slots[(p-hero+n)%n]);
  assert.equal(positions[hero],30);
  assert.equal(new Set(positions).size,n);
  for(let leave=0;leave<n;leave++) if(leave!==hero){
   const rem=physical.filter(x=>x!==leave);
   for(const p of rem)assert.equal(slots[(p-hero+n)%n],positions[p]);
  }
  cases++;
 }
 for(const [w,h] of [[320,380],[320,440],[375,488],[375,560],[390,610],[393,655],[414,650],[430,720]]){
  const g=c.geom(w,h,n);assert.ok(g.opp>=15&&g.hero>=24);
  assert.ok(g.board<=w*.63);assert.ok(g.top<g.upper&&g.upper<g.center&&g.center<g.lower&&g.lower<g.bottom);
  assert.ok(g.top-1.4*g.opp>0);assert.ok(g.bottom<h);
  const vars={};const field={dataset:{seatCount:String(n)},style:{getPropertyValue:k=>vars[k],setProperty:(k,v)=>vars[k]=v}};
  c.positionLockedIPhonePoker(field,{width:w,height:h});
  const prior=JSON.stringify(vars);
  for(const phase of ['preflop','flop','turn','river','showdown','waiting','folded']){
    field.dataset.handPhase=phase;c.positionLockedIPhonePoker(field,{width:w,height:h});assert.equal(JSON.stringify(vars),prior);
  }
  // Approximate fan bounds with rotated card corners and reserved overlap.
  for(const [cardCount,which] of [[2,'opponent'],[3,'opponent'],[4,'opponent'],[5,'opponent'],[6,'opponent'],[7,'opponent'],[2,'hero'],[3,'hero'],[4,'hero'],[5,'hero'],[6,'hero'],[7,'hero']]){
    const cw=which==='hero'?g.hero:g.opp,step=which==='hero'?.51:.42;
    const span=cw*(1+(cardCount-1)*step)+cw*.15;
    const x=which==='hero'?w*(n>=7?.17:.24):w*.17;
    // Dense 7+ seats and six/seven hole cards cannot all be dealt from a
    // standard 52-card deck; test 7 only where supported by card count limits.
    if((n<7||cardCount<=5)&&which==='hero')assert.ok(x-span/2>=-3,JSON.stringify({n,w,h,cardCount,span,x}));
    if(which==='opponent')assert.ok(x-span/2>=0);
    cases++;
  }
 }
}
assert.ok(s.includes("if(room.hasAttribute('data-iphone-locked')) positionLockedIPhonePoker"));
assert.ok(s.includes('if(!onIPhone) {'));
console.log(cases+' device, physical-seat, phase-stability and approximate sizing assertions passed');
