// Display only. WORLD seat IDs change on every buy-in. Keep just one seat,
// no names or cards, and never use the displayed totals to submit an action.
const ofcSeatKey510='pt:ofc:seat:510';
let ofcSeatMemory510=null;
function readOfcSeat510(key){
  if(ofcSeatMemory510?.key===key)return ofcSeatMemory510;
  try{
    const record=JSON.parse(localStorage.getItem(ofcSeatKey510));
    if(record?.key===key)return record;
  }catch{}
  return null;
}
function saveOfcSeat510(record){
  ofcSeatMemory510=record;
  try{localStorage.setItem(ofcSeatKey510,JSON.stringify(record))}catch{}
}
function rememberOfcJoin510(uid,seat,amount){
  if(uid&&seat&&Number.isSafeInteger(amount)&&amount>0)
    saveOfcSeat510({key:JSON.stringify([uid,seat]),start:{[seat]:amount}});
}
function forgetOfcSeat510(uid,seat){
  const key=JSON.stringify([uid,seat]);
  if(ofcSeatMemory510?.key===key)ofcSeatMemory510=null;
  try{
    if(JSON.parse(localStorage.getItem(ofcSeatKey510))?.key===key)localStorage.removeItem(ofcSeatKey510);
  }catch{}
}
function useOfcStacks510({scope,uid,tableId,players,handId,active,rows,buyIn}){
  const ref=React.useRef(null);
  const club=scope==='club',world=scope==='world';
  // WORLD tableId is the viewer's per-entry seat ID, not the pool identifier.
  const key=world&&uid&&tableId?JSON.stringify([uid,tableId]):'';
  const observed=!!key&&ref.current?.key===key;
  const prev=observed?ref.current:key?readOfcSeat510(key):null;
  const hand=handId??'';
  const valid=n=>Number.isFinite(n)&&n>=0?n:null;
  const id=p=>club?p.uid:p.id;
  const seats=new Map(),results=new Map();
  if(club||world){
    for(const p of players||[])if(p&&id(p))seats.set(id(p),p);
    for(const r of rows||[])if(r&&id(r))results.set(id(r),r);
  }
  const ids=[...new Set([...seats.keys(),...results.keys()])];
  const start=Object.fromEntries(ids.map(k=>{
    // All club seats buy in for the configured amount. buyTotal includes top-ups.
    if(club)return [k,valid(buyIn)>0?buyIn:null];
    const actual=valid(seats.get(k)?.sessionStart);
    const cached=actual>0?actual:valid(prev?.start?.[k]);
    const firstDeal=!active&&!hand&&!results.size;
    const arrived=observed&&!(Object.prototype.hasOwnProperty.call(prev?.start??{},k))&&!results.has(k);
    return [k,cached??(firstDeal||arrived?valid(seats.get(k)?.stack):null)];
  }));
  const opening=Object.fromEntries(ids.map(k=>{
    const p=seats.get(k),r=results.get(k);
    if(active&&p&&!p.waiting&&p.inHand!==false)return [k,valid(p.stack)];
    // Use immutable result values. A top-up can change p.stack during review.
    if(club&&valid(r?.stack)!==null&&Number.isFinite(r?.money))
      return [k,valid(Math.round((r.stack-r.money)*100)/100)];
    return [k,world&&hand&&prev?.hand===hand?valid(prev.opening?.[k]):null];
  }));
  const track=!!key&&seats.has(tableId);
  React.useLayoutEffect(()=>{
    if(!track){ref.current=null;return}
    const record={key,hand,start,opening};
    ref.current=record;
    if(JSON.stringify(record)!==JSON.stringify(prev))saveOfcSeat510(record);
  });
  return {start,opening};
}
