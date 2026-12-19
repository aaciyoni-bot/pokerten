// Derive display-only row values from the revealed boards. Settlement always
// belongs to the server. "opening" contains stacks before this particular deal.
function ofcScore510(rows,players,pv,opening={}){
 if(!Array.isArray(rows)||!rows.length||rows.length>3)return {};
 const id=r=>r?.id??r?.uid, keys=['top','mid','bot'];
 if(rows.some(r=>!id(r))||new Set(rows.map(id)).size!==rows.length)return {};
 const unit=Number.isFinite(pv)&&pv>0?Math.round(pv*100):0;
 const points=rows.every(r=>Number.isSafeInteger(r.pts))&&rows.reduce((n,r)=>n+r.pts,0)===0;
 const gross=rows.map(r=>unit&&points?r.pts*unit:null);
 const world=rows.every(r=>r.id!=null&&r.money==null);
 const totals=rows.map((r,i)=>{
  if(Number.isFinite(r.money))return Math.round(r.money*100);
  if(!world||!Number.isSafeInteger(r.stack)||r.stack<0||gross[i]==null)return null;
  if(gross[i]===0)return 0;
  // WORLD uses whole chips and no rake. A loser with chips remaining
  // has paid in full. A short stack can reduce every winner's payout.
  if(gross[i]<0&&r.stack>0)return gross[i];
  const before=opening?.[r.id];
  if(!Number.isSafeInteger(before)||before<=0)return null;
  const delta=(r.stack-before)*100;
  if(delta*gross[i]<0||Math.abs(delta)>Math.abs(gross[i]))return null;
  return delta;
 });
 if(world&&unit&&points){
  if(gross.every((g,i)=>g>=0||totals[i]===g)){
   for(let i=0;i<rows.length;i++)totals[i]=gross[i];
  }else if(totals.filter(t=>t===null).length===1){
   // With one missing opening stack, chip conservation fixes its delta.
   const i=totals.indexOf(null), diff=-totals.reduce((n,t)=>n+(t??0),0);
   if((gross[i]>0&&diff>=0&&diff<=gross[i])||(gross[i]<=diff&&diff<0))totals[i]=diff;
  }
 }
 const chips=n=>n==null?null:(n/100||0);
 const scores=Object.fromEntries(rows.map((r,i)=>[id(r),{
  details:false,top:null,mid:null,bot:null,scoop:null,raw:chips(gross[i]),
  adjust:totals[i]!=null&&gross[i]!=null?chips(totals[i]-gross[i]):null,total:chips(totals[i])
 }]));
 if(!unit||!points||rows.length<2)return scores;
 function evaluate(r){
  if(r.foul===true)return {foul:true,bonus:[0,0,0]};
  if(r.foul!==false)return null;
  const p=Array.isArray(players)?players.find(a=>id(a)===id(r)):null;
  const cards=keys.map(k=>r[k]??p?.[k]);
  if(cards.some((line,k)=>!Array.isArray(line)||line.length!==(k?5:3)))return null;
  const natural=c=>c&&!c.hidden&&Number.isInteger(c.v)&&c.v>=2&&c.v<=14&&['♠','♣','♦','♥'].includes(c.suit);
  const all=cards.flat(),wild=all.filter(c=>c?.v===0);
  if(wild.length>2||all.some(c=>!c||c.hidden||(c.v!==0&&!natural(c))))return null;
  let subs=r.resolved??p?.resolved;
  if(wild.some(c=>!natural(subs?.[c.id]))){
   if(wild.some(c=>!c.id)||new Set(wild.map(c=>c.id)).size!==wild.length)return null;
   subs=ofcBoard({top:cards[0],mid:cards[1],bot:cards[2]}).resolved;
  }
  const ev=cards.map((line,k)=>(k?ofcEval5:ofcEval3)(line.map(c=>c.v===0?subs[c.id]:c)));
  const bonus=[ofcRoyalTop(ev[0]),ofcRoyalMid(ev[1]),ofcRoyalBot(ev[2])];
  if(ofcCmp(ev[0],ev[1])>0||ofcCmp(ev[1],ev[2])>0||
     (r.roy!=null&&bonus[0]+bonus[1]+bonus[2]!==r.roy))return null;
  return {ev,bonus,foul:false};
 }
 const boards=rows.map(evaluate);
 if(boards.some(b=>!b))return scores;
 // Score each pairing once. A foul concedes the three rows and the
 // three-row bonus to a valid board. Two fouls cancel each other out.
 const parts=rows.map(()=>[0,0,0,0]);
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=boards[i],b=boards[j];
  let wins=0;
  for(let k=0;k<3;k++){
   const win=a.foul||b.foul?Number(b.foul)-Number(a.foul):ofcCmp(a.ev[k],b.ev[k]);
   wins+=win;
   const net=win+a.bonus[k]-b.bonus[k];
   parts[i][k]+=net;parts[j][k]-=net;
  }
  if(Math.abs(wins)===3){parts[i][3]+=wins;parts[j][3]-=wins}
 }
 if(parts.some((line,i)=>line.reduce((a,b)=>a+b,0)!==rows[i].pts))return scores;
 rows.forEach((r,i)=>{
  const [top,mid,bot,scoop]=parts[i].map(n=>chips(n*unit));
  Object.assign(scores[id(r)],{top,mid,bot,scoop,details:true});
 });
 return scores;
}
