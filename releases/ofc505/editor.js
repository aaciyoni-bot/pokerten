 const ofcSending=React.useRef(null);
 const [intent,setIntent]=React.useState(null);
 const discards=pending.filter(c=>!Object.prototype.hasOwnProperty.call(placements,c.id));
 const describe=cards=>cards.map(c=>c.v===0?'Joker':pt495Rank(c)+pt495Suit(c)).join(' ');
 const complete=turn&&!!dealKey&&count===t.need&&pending.length-count===discards.length&&
  rows.every(([key,,cap])=>(me?.[key]||[]).length+Object.values(placements).filter(k=>k===key).length<=cap);
 const receipt=ofcReceipt505(t,seatId,intent);
 const expired=!!t.deadline&&now>=t.deadline;
 const submitting=receipt==='pending'&&busy;
 async function confirmOFC(){
  if(!complete||durak||drag||pointer.current||paused||busy||expired||ofcSending.current)return;
  const placed={...placements};
  const move={seatId,owner:mine,handId:t.handId,pool:t.pool,key:dealKey,placed,discards};
  ofcSending.current=move;setIntent(move);
  try{await action('place',{placements:placed})}
  finally{if(ofcSending.current===move)ofcSending.current=null}
 }
 const ofcStatus=()=>{
  if(submitting)return 'Confirming…';
  if(turn&&expired)return 'Time up · Checking table…';
  if(receipt==='pending'&&complete)return 'Not confirmed · Tap Confirm again';
  if(receipt==='different'&&(!turn||!count))return 'Turn ended · Check the cards played';
  if(receipt==='matched'&&!turn&&!idle)return 'Confirmed'+(intent.discards.length?' · Discarded '+describe(intent.discards):'');
  if(complete)return (remaining<=5?'Confirm now':'Ready to confirm')+(discards.length?' · Discard '+describe(discards):'');
  return '';
 };
