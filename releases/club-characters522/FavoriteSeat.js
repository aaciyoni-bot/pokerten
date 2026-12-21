// Save the character currently seated. The server obtains the name and portrait
// from this exact seat, and never accepts an identity from the viewer.
function FavoriteSeat522({user,clubId,game,tableId,seat}){
 const h=React.createElement, [phase,set]=React.useState('hidden'),gate=React.useRef(false);
 const current=React.useRef(null);
 const allowed=()=>!!seat && seat.isBot===true && !!seat.uid && !!seat.fundingUid &&
   !seat.lineupRequest && !seat.leaveReq && !seat.leavingAt &&
   isGodUser(user)&&canManageGame(user,'poker')&&clubId===CLUB_ID;
 const key=JSON.stringify([user.uid,clubId,game,tableId,seat.uid,seat.name,seat.seatIndex,seat.seatStartedAt??null]);
 React.useEffect(()=>{
   let live=true;
   current.current=key;gate.current=false;set('hidden');
   if(allowed())probeCharacters522(user,clubId,game).then(ok=>{
    if(live&&ok&&allowed())set('ready');
   }).catch(()=>{});
   return()=>{live=false;current.current=null;};
 },[key]);
 const he=ptL518.current()==='he';
 const captions=he?{ready:'שמירה למועדפים',busy:'שומר…',done:'נשמר במועדפים',error:'ניסיון חוזר'}:
  {ready:'Save to favorites',busy:'Saving…',done:'Saved to favorites',error:'Retry'};
 async function save(){
  if(current.current!==key||gate.current||phase==='done'||!allowed())return;
  gate.current=true;set('busy');
  try{
   const res=await pokerCommand('pkTableManage',{op:'club-characters',clubId,game,action:'star',
    tableId,targetUid:seat.uid,seatIndex:seat.seatIndex,seatStartedAt:seat.seatStartedAt??null});
   if(current.current!==key||!allowed())return;
   if(res?.ok!==true||res.version!==1||res.starred!==true||res.name!==seat.name)throw Error();
   set('done');
  }catch(e){if(current.current===key&&allowed())set('error');}
  finally{if(current.current===key)gate.current=false;}
 }
 if(phase==='hidden'||!allowed()||current.current!==key)return null;
 return h('div',{dir:he?'rtl':'ltr'},h('button',{type:'button','data-favorite-seat':'522','aria-label':captions[phase],
  onClick:save,disabled:phase==='done'||phase==='busy',
  className:'w-full mt-2 bg-slate-800 border border-white/15 text-white py-2 rounded-xl font-bold text-xs',
  style:{minHeight:44}},h('span',{'aria-hidden':true,style:{color:'#f0c573'}},phase==='done'?'★ ':'☆ '),captions[phase]),
  phase==='error'&&h('p',{role:'alert',className:'text-xs text-amber-200 mt-1'},
    he?'השמירה לא אושרה. בדוק את המושב ואם יש מקום במועדפים.':'Check the seat and available favorites before retrying.'));
}
