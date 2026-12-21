// Presentation only. Data attributes, filters, network calls and user names retain their original values.
const isHebrew519 = () => ptL518.current()==='he';
const gameName519 = (() => {
  const names = new Map(Object.entries({
    NLH:'טקסס הולדם', NLHE:'טקסס הולדם', "TEXAS HOLD'EM":'טקסס הולדם', "HOLD'EM":'טקסס הולדם',
    'TEXAS HOLDEM':'טקסס הולדם', HOLDEM:'טקסס הולדם',
    DC:'בחירת הדילר', 'DEALER CHOICE':'בחירת הדילר', "DEALER'S CHOICE":'בחירת הדילר',
    PINE:'פיינאפל', PINEAPPLE:'פיינאפל', OFC:'פוקר סיני', 'CHINESE POKER':'פוקר סיני',
    'OPEN FACE CHINESE':'פוקר סיני', 'OPEN FACE CHINESE POKER':'פוקר סיני',
    DURAK:'דוראק', 'FIVE-O':'פייב או', FIVEO:'פייב או','FIVE O':'פייב או',
    RUMMY:'רמי', CASINO:'קזינו', POKER:'פוקר', TOURNAMENTS:'טורנירים',
    'SPIN & CASH':'ספין אנד קאש', SPIN:'ספין',
    'NO LIMIT':'ללא הגבלה','POT LIMIT':'הגבלת קופה','POT LIMIT · 5 MAX':'הגבלת קופה · עד 5 שחקנים',
    'PINEAPPLE OFC':'פוקר סיני פיינאפל','CLASSIC · 36 CARDS':'קלאסי · 36 קלפים'
  }));
  return value=>{
    if(!isHebrew519()||typeof value!=='string')return value;
    const key=value.trim().replace(/[’‘]/g,"'").toUpperCase();
    if(key==="DC · DEALER'S CHOICE")return 'בחירת הדילר';
    if(key==='OMAHA 7 · PLO7')return 'אומהה 7';
    const omaha=/^(PLO|NLO|OMAHA)\s*([4-7])?$/.exec(key);
    if(omaha)return 'אומהה '+(omaha[2]||'4')+(omaha[1]==='NLO'?' ללא הגבלה':'');
    return names.get(key)??value;
  };
})();
function gameStakes519(name, amount, dir='ltr') {
  const h=React.createElement;
  return h(React.Fragment,null,h('bdi',{dir:'auto'},name),' ',h('bdi',{dir,className:'pt519-amount'},amount));
}
function worldName519(t,fmt){
  const name=gameName519(t.game);
  if(t.game==='DURAK')return gameStakes519(name+' '+(t.variant==='perevodnoy'?'העברות':'קלאסי')+' · '+t.deckSize+' קלפים',fmt(t.buyIn));
  if(t.game==='OFC')return gameStakes519(name+' '+(t.variant==='classic'?'קלאסי':'ג׳וקר'),fmt(t.point)+' לנקודה','rtl');
  return gameStakes519(name,fmt(t.sb)+'/'+fmt(t.bb));
}

// Some lobbies receive a generated display name alongside the game identifier.
function displayAlias519(text, variant){
  if(!isHebrew519()||typeof text!=='string')return text;
  const parts=text.split(/^(.*?)\s+·\s+(\d+(?:[.,]\d+)*\/\d+(?:[.,]\d+)*)$/);
  const name=parts.length===4?parts[1]:text;
  const label=gameName519(name);
  if(label===name||label!==gameName519(variant))return text;
  return parts.length===4?label+' · '+parts[2]:label;
}
