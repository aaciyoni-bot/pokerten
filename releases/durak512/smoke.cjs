'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2],'utf8');
function cut(a,b){
 const start=html.indexOf(a),end=html.indexOf(b,start+1);
 assert.ok(start>=0&&end>start);
 return html.slice(start,end);
}
const sandbox={window:{__pkDeck4:true},React:{createElement:(tag,props,...kids)=>({tag,props,kids})},
  SUIT_COLORS_4:{'♣':'green','♦':'blue','♥':'red','♠':'black'},SUIT_COLORS:{'♣':'black'},
  PCard:'PCard',SuitGlyph:'SuitGlyph'};
vm.runInNewContext(cut('function pt495Rank(','function qualifies495(')+cut('function DurakTrump512(','function Card495('),sandbox);
for(const [suit,symbol] of Object.entries({C:'♣',D:'♦',H:'♥',S:'♠'})){
 for(const [v,val] of [[8,'8'],[10,'10'],[14,'A']]){
  for(const stock of [0,1,20]){
   const el=sandbox.DurakTrump512({suit,stock,card:{v,suit:symbol}});
   assert.equal(el.props['data-suit'],symbol);
   assert.equal(el.props['data-rank'],stock?val:'');
   const glyph=el.kids[0];
   assert.equal(glyph.tag,stock?'PCard':'SuitGlyph');
   if(stock)assert.deepEqual({...glyph.props.card},{val,suit:symbol});
   else assert.equal(glyph.props.color,sandbox.SUIT_COLORS_4[symbol]);
  }
 }
}
sandbox.window.__pkDeck4=false;
assert.equal(sandbox.DurakTrump512({suit:'♣',stock:0}).kids[0].props.color,'black');
assert.equal(sandbox.DurakTrump512({suit:'♠',stock:2,card:{hidden:true,v:9}}).props['data-rank'],'');
for(let count=0;count<=52;count++){
 const cards=Array.from({length:count},(_,i)=>i);
 const rows=sandbox.durakTray512(cards,(c,i,style)=>{
  assert.equal(c,i);assert.ok(Number.isFinite(parseFloat(style['--tilt'])));return c;
 });
 assert.ok(rows.every(r=>r.kids[0].length<=10));
 assert.deepEqual([...rows.flatMap(r=>r.kids[0])],cards);
}
for(const term of ['durak-hand pt512-hand','w491-own pt512-hand','--overlap:min(','function durakRead512(',
 'generation===peekGeneration','data.version!==t.version','current.current.seq===seq','snapshot?.key===key',
 'isGod&&ptView506(()=>setGodView(!godViewRequested),godViewRequested', 'mask:var(--ft-title-mask)',
 'className:\'ft-nameplate\''])assert.ok(html.includes(term),term);
console.log('Verified trump visibility and deck colours, 0–52 cards, viewer scope and FIVE-O title.');
