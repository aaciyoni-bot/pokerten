// Public fixture only. Script runs in isolation with all Firebase requests mocked.
window.showHand495=function(game,review=false){
 const cards=s=>s.split(' ').filter(Boolean).map(x=>{const suit=x.slice(-1),val=x.slice(0,-1),v=({A:14,K:13,Q:12,J:11})[val]||Number(val);return {id:x,suit,val,v}});
 const [hero,other]=table.players;
 Object.assign(hero,{name:'Alex',avatarSeed:'av3d::designer',stack:2450});
 Object.assign(other,{name:'Maya',avatarSeed:'av3d::asia-woman',stack:1860});
 Object.assign(table,{handId:'deal495',version:review?'5':'4',turn:true,turnId:'me',deadline:Date.now()+21000});
 if(game==='DURAK'){
  Object.assign(table,{defenderId:'me',attackerId:'other',stock:23,trump:cards('8♦')[0],
   cards:cards('7♣ 10♥ Q♠ K♥ A♣ J♦'),pairs:[{a:cards('9♣')[0],d:cards('J♣')[0]},{a:cards('9♥')[0],d:null}]});
  other.cardCount=4;
 }else{
  Object.assign(table,{pending:review?[]:cards('3♣ 9♦ 7♠'),need:review?0:2,myDiscards:cards(review?'2♠ 5♦ J♠ 9♦':'2♠ 5♦ J♠'),street:4});
  Object.assign(hero,{top:cards(review?'Q♠ Q♥ 3♣':'Q♠ Q♥'),mid:cards(review?'K♥ K♣ 6♠ 6♦ 7♠':'K♥ K♣ 6♠ 6♦'),bot:cards('4♥ 8♥ 10♥ J♥ A♥')});
  Object.assign(other,{top:cards('7♦ 7♣ 3♠'),mid:cards('A♦ A♠ 2♦ 2♣ 8♦'),bot:cards('9♣ 10♣ J♣ Q♣ K♠')});
  if(review)Object.assign(table,{turn:false,turnId:null,phase:'idle',results:{handId:'deal495',endedAt:Date.now(),rows:[{id:'me',pts:9,foul:false,rainbow:true},{id:'other',pts:-9,foul:false,rainbow:false}]}});
 }
 table=structuredClone(table);
}
