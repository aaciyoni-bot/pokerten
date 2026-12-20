// Durak renders one shared deck in the hand, on the felt and in the trump slot.
function DurakTrump512({card,suit,stock}){
 const h=React.createElement;
 const visible=Number(stock)>0&&card&&!card.hidden&&card.v!==0&&!!pt495Rank(card);
 const symbol=pt495Suit({suit:visible?card.suit||suit:suit||card?.suit});
 const ink=(window.__pkDeck4?SUIT_COLORS_4:SUIT_COLORS)[symbol]||'#111827';
 const rank=visible?pt495Rank(card):'';
 return h('div',{className:'durak-trump-card pt512-trump','data-suit':symbol,'data-rank':rank,role:'img',
   'aria-label':'Trump '+rank+symbol,dir:'ltr'},
  visible?h(PCard,{card:{val:rank,suit:symbol},size:'lg'}):
    symbol?h(SuitGlyph,{s:symbol,color:ink,size:'.76em'}):'–');
}
// Keep indices exposed. Each line sizes itself against its parent, independently
// of the viewport and independently of the available space in another table.
function durakTray512(cards,render){
 const rows=Math.max(1,Math.ceil(cards.length/10)),cols=Math.ceil(cards.length/rows);
 return Array.from({length:rows},(_,r)=>{
  const start=r*cols,line=cards.slice(start,start+cols),n=line.length;
  return React.createElement('div',{key:r,className:'pt512-line',style:{'--cols':n,'--seams':Math.max(1,n-1)}},
    line.map((c,i)=>{
     const x=(2*i-n+1)/Math.max(n-1,2);
     return render(c,start+i,{'--tilt':(rows>1?0:x*5)+'deg','--rise':(rows>1?0:x*x*4)+'px'});
    }));
 });
}
