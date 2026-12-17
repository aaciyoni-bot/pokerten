window.scratchCalls=[];
const scratchOriginal=window.fb.fx;
const readyPreview=location.search.includes('previewScratch');
let scratchWallet={...demoWorld,claims:{...demoWorld.claims,...(readyPreview?{scratch:Date.now()}:{})}};
window.fb.fx=async(name,i)=>{
 if(name!=='pkWorld')return scratchOriginal(name,i);
 window.scratchCalls.push(i.op);
 if(i.op==='scratch'){
  if(scratchWallet.claims.scratch)throw Error('Already claimed');
  await new Promise(resolve=>setTimeout(resolve,250));
  scratchWallet={...scratchWallet,balance:scratchWallet.balance+1500,claims:{...scratchWallet.claims,scratch:Date.now()}};
  return {...scratchWallet,serverNow:Date.now(),rewardAmount:1500};
 }
 return {...scratchWallet,serverNow:Date.now()};
};
