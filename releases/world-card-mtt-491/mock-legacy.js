window.legacyCalls=[];
const oldWorld=window.fb.fx;
window.fb.fx=async(name,i)=>{
 if(name==='pkWorld'){
  window.legacyCalls.push(i);
  if(i.op==='mttList'||i.cardVersion!==undefined||i.eventKey!==undefined)throw Error('Unsupported legacy API');
 }
 return oldWorld(name,i);
};
