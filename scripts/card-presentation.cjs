'use strict';

// The desktop and native shells share the same table UI but build separately.
// Decorate the shared card and seat templates without changing table state.
function applyCardPresentation(source) {
  if (source.includes('data-printed-face')) return source;
  function replaceOne(before, after) {
    if (source.split(before).length !== 2) throw Error('Poker presentation template changed: '+before.slice(0,50));
    source = source.replace(before, () => after);
  }
  replaceOne('poker-table-finish.css?v=1','poker-table-finish.css?v=5');
  replaceOne("src:desktopTable?'assets/design/desktop-rail-394.webp':'assets/design/table-blue-v333.webp'",
    "src:desktopTable?'assets/design/rail-led-landscape.svg':'assets/design/rail-led-portrait.svg'");
  const size = '"data-card-size": size || \'md\',';
  replaceOne(size, size + '\n    "data-printed-face": CARD_VALUES.includes(String(card.val)) && SUITS.includes(card.suit) || undefined,\n    "aria-label": String(card.val) + card.suit,');
  const style = 'height: D.h,\n      // winning-combination';
  replaceOne(style, "height: D.h,\n      '--face-x': CARD_VALUES.indexOf(String(card.val))*100/(CARD_VALUES.length-1)+'%',\n      '--face-y': (SUITS.indexOf(card.suit) + (!deck4 && SUITS.indexOf(card.suit)>=2 ? 2 : 0))*20+'%',\n      // winning-combination");
  const podClass = source.indexOf('className: `player-pod cursor-pointer');
  const start = source.lastIndexOf('React.createElement("div", {',podClass);
  const end = source.indexOf(', setts.isDealerChoice && gs.dcUid',podClass);
  if(podClass<0 || start<0 || end<podClass) throw Error('Player portrait template changed');
  const original = source.slice(start,end);
  const portrait = original.slice(0,original.indexOf('{')+1) + '\n      ' + original.slice(original.indexOf('className:'))
    .replace('backgroundImage: `url(${avatarUrl(p)})`',"backgroundImage: `url(${avatarUrl(p)})`, '--turn-arc': isTurn ? timerPct*360+'deg' : undefined");
  const behavior = original.slice(original.indexOf('{')+1,original.indexOf('className:')).trim();
  source = source.slice(0,start) + source.slice(end+2);
  const label = 'className: "poker-player-info mt-1';
  const labelAt=source.indexOf(label);
  if(labelAt<0) throw Error('Missing player information');
  const labelStart=source.lastIndexOf('React.createElement("div", {',labelAt)+'React.createElement("div", {'.length;
  source=source.slice(0,labelStart)+'\n      '+behavior+'\n      '+source.slice(labelAt);
  replaceOne(label,'className: "poker-player-info poker-seat-plaque mt-1');
  const name='}, React.createElement("div", {\n      className: "poker-player-name';
  replaceOne(name,'}, '+portrait+', React.createElement("div", {\n      className: "poker-player-name');
  const fan="    for (const [fan, shift] of adjustments) fan.style.setProperty('--poker-fan-x',shift+'px');";
  replaceOne(fan,fan+'\n    ('+placeSeatLabels.toString()+')(field,base);');
  const title = "const tableTitle = setts.tableName || setts.name || tableVariant;";
  replaceOne(title,title + "\n  const feltTitle = setts.tableName || setts.name || tableState.name || tour?.name || tableVariant;");
  const branding = "React.createElement('strong', {className:'poker-felt-wordmark'}, 'POKERTEN')";
  replaceOne(branding, `desktopTable && React.createElement('span',{className:'poker-felt-table-line',dir:'auto',title:[feltTitle,tableClubName].filter(Boolean).join(' · ')},
    [feltTitle,tableClubName].filter(Boolean).join(' · ')),
    desktopTable && React.createElement('span',{className:'poker-felt-game-line',dir:'ltr'},
    [feltTitle===tableVariant?'':tableVariant,tableStakes].filter(Boolean).join(' · ')), ` + branding);
  const rows = "community.querySelectorAll('.poker-board,.poker-total-pot')";
  replaceOne(rows,"community.querySelectorAll('.poker-board,.poker-total-pot,.poker-table-caption:has(.poker-felt-table-line)')");
  return source;
}

function placeSeatLabels(field, base) {
  for (const plaque of field.querySelectorAll('.poker-seat-plaque')) {
    const bounds=plaque.getBoundingClientRect();
    const previous=parseFloat(plaque.style.getPropertyValue('--plaque-shift')) || 0;
    const shift=Math.round(Math.max(base.left+3-bounds.left+previous,Math.min(0,base.right-3-bounds.right+previous))*10)/10;
    if (shift!==previous) plaque.style.setProperty('--plaque-shift',shift+'px');
    const hero=plaque.closest('.poker-seat-hero');
    if (!hero) continue;
    for (const label of hero.querySelectorAll('.poker-hand-status,.poker-bet-hero,.poker-result-meta:not(:empty)')) {
      const rect=label.getBoundingClientRect();
      const moved=parseFloat(label.style.getPropertyValue('--seat-detail-shift')) || 0;
      const offset=Math.max(0,Math.min(base.right-rect.right+moved-3,bounds.right+shift-previous+7-rect.left+moved));
      label.style.setProperty('--seat-detail-shift',Math.round(offset*10)/10+'px');
    }
  }
}
module.exports={applyCardPresentation};
