'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const root=process.argv[2], read=k=>fs.readFileSync(path.join(root,k),'utf8');
const sha=k=>require('node:crypto').createHash('sha256').update(read(k)).digest('hex').slice(0,12);
const model='assets/js/poker-range-model.js', worker='assets/js/poker-equity-worker.js', runtime='assets/js/poker-runtime.js';
const html=read('index.html');
for (const file of [model,runtime]) assert(html.includes('src="'+file+'?v='+sha(file)+'"'));
assert(read(worker).includes(read(model)));
assert(html.includes("fx('pkWorld'") && html.includes("fx('pkTick'") && html.includes("request('bot'"));
const card=id=>({id,val:id.slice(0,-1),suit:id.slice(-1)});
const cards=a=>a.map(card);
let state=1782;
const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const math=Object.create(Math,{random:{value:random}});
// Load the shipped worker with an isolated global object, no private opponents and no network.
const boot=Function('self','globalThis','Math','module',read(worker));
class TestWorker {
  constructor(url){
    assert.equal(url,worker+'?v='+sha(worker));
    const scope=this.scope={postMessage:data=>this.onmessage({data})};
    boot(scope,scope,math,undefined);
    assert.equal(typeof scope.PokerRangeModel.decide,'function');
  }
  postMessage(data){this.scope.onmessage({data});}
  terminate(){}
}
async function run(){
  const api=require(path.join(root,runtime)).createWorkerClient(TestWorker);
  const board=cards(['7♠','6♥','9♥']);
  try {
    const hands={
      straight: ['10♣','8♦','A♦','3♣','2♠','Q♣','K♠'],
      topSet: ['9♣','9♠','J♦','8♦','3♣','2♠','4♣']
    };
    for (const n of [4,5,6,7]) for (const [label,hand] of Object.entries(hands)) {
      for (const omahaPotLimit of (n===7?[true]:[true,false])) {
        const game='Omaha '+n;
        const hole=cards(hand.slice(0,n));
        const b={uid:'a',isBot:true,botStyle:'balanced',status:'active',seatIndex:0,stack:300,bet:0,cards:hole};
        const players={a:b};
        for(let i=1;i<=3;i++)players['s'+i]={uid:'s'+i,seatIndex:i,stack:300,status:'active',bet:i===1?50:0};
        const g={phase:'flop',currentGameType:game,handBB:1,highestBet:50,minRaise:50,pots:[{amount:50}],board,dealerUid:'s2'};
        const t={settings:{baseGameType:'Dealer Choice',omahaPotLimit},players};
        const started=performance.now();
        const move=await api.request('bot',[g,t,b]);
        const ms=Math.round(performance.now()-started);
        assert(ms<8000,game+" worker timeout");
        console.log(game,omahaPotLimit?'PL':'NL',label,move?.type,ms+"ms");
        assert(['call','raise'].includes(move?.type), game+' '+label+' against an opening pot bet');
        if (move.type==='raise') assert(move.amt>=100 && move.amt<=(omahaPotLimit?200:b.stack));
      }
    }
    const royal=cards(['A♥','K♥']),low=cards(['2♥','3♦']);
    const odds=await api.request('real',[[{uid:'a',cards:royal},{uid:'b',cards:low}],cards(['Q♥','J♥','10♥','4♠','5♣']),'NLH']);
    assert.equal(odds?.a,100);
    assert.equal(odds?.b,0);
    console.log('Verified worker cache keys, Omaha 4–7 straight and top set decisions and Hold’em equity');
  } finally {api.close();}
}
run().catch(err=>{console.error(err); process.exitCode=1;});
