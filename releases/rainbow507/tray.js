// Local ordering for the active Fantasyland hand. Keep the deal, staged rows
// and discard list in their original order for confirmation and hand receipts.
function ofcTray507(cards,mode){
 if(mode!=='789'&&mode!=='777')return cards;
 const suits=['♠','♣','♥','♦'];
 const bySuit=c=>suits.indexOf(pt495Suit(c));
 return [...cards].sort((a,b)=>{
  if(a.v===0||b.v===0)return Number(a.v===0)-Number(b.v===0);
  const suit=bySuit(a)-bySuit(b),rank=a.v-b.v;
  return mode==='789'?(suit||rank):(rank||suit);
 });
}
function ofcNext507(result){
 if(!result||result.foul!==false)return '';
 if([14,15,16].includes(result.fl))return 'Next hand · '+result.fl+' cards';
 return result.fl===0&&result.rainbow===true?'Next hand · Regular deal':'';
}
function OFCSort507({mode,select,disabled,scope,pointer,warning}){
 const h=React.createElement;
 function sort(id,suits,label){
  return h('button',{key:id,type:'button','aria-label':id+' · '+label,'aria-pressed':mode===id,
   title:label,'data-ofc-sort':id,disabled,
   ...pt497Control(()=>{if(!disabled&&!pointer.current)select(id)},scope+'|'+id)},
   ...Array.from(id,(rank,i)=>h('span',{key:i,'aria-hidden':true,'data-pip':suits[i]},rank)));
 }
 return h('div',{className:'pt507-sort',role:'group','aria-label':'Sort cards in hand',dir:'ltr'},
  warning?h('strong',{role:'alert'},'Foul · Check rows'):null,
  sort('789','♥♥♥','Sort by suit, then rank'),sort('777','♠♥♦','Group equal ranks'));
}
// Choose a balanced two-line break between groups when one fits. Keep all
// cards the same width and preserve the full drag-back target on the rack.
function ofcLines507(cards,mode,nodes){
 if(!mode||cards.length<=9)return nodes;
 const family=c=>c.v===0?'joker':mode==='777'?c.v:pt495Suit(c);
 const n=cards.length;
 let cut=Math.ceil(n/2),cost=Infinity;
 for(let i=n-9;i<=9;i++){
  const score=Math.abs(n-2*i)+(family(cards[i-1])===family(cards[i])?10:0);
  if(score<cost||score===cost&&i>cut){cut=i;cost=score}
 }
 const cols=Math.max(cut,n-cut);
 const style={'--line-fit':'calc((100cqw - '+(4*(cols-1))+'px) / '+cols+')'};
 return [nodes.slice(0,cut),nodes.slice(cut)].map((row,i)=>
   React.createElement('div',{className:'pt507-line',key:'line'+i,style},row));
}
