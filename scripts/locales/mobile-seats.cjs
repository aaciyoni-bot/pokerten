'use strict';

// Reuse the seat's existing status elements, including its tournament and
// countdown rules. The phone plaque can move independently of the card anchor.
function mobileSeats(html, version) {
  function position(marker) {
    const i=html.indexOf(marker);
    if(i<0 || i!==html.lastIndexOf(marker)) throw Error('Seat presentation template changed: '+marker);
    return i;
  }
  if (!html.includes("className:'poker-dc-marker'")) {
    const condition = 'setts.isDealerChoice && gs.dcUid === p.uid';
    const oldBadge = condition + ` && React.createElement("div", {
      className: "absolute -right-3 top-0 w-5 h-5 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center shadow-lg border border-rose-300 z-30"
    }, "DC"), `;
    const start = position(oldBadge);
    html = html.slice(0, start) + html.slice(start + oldBadge.length);
    const portrait = position("gs.dealerUid === p.uid && React.createElement('span', {className:'poker-dealer-marker'");
    const badge = condition + ` && React.createElement('span', {
      className:'poker-dc-marker', title:"Dealer's Choice", 'aria-label':"Dealer's Choice",
    }, 'DC'), `;
    html = html.slice(0, portrait) + badge + html.slice(portrait);
    const head = position('</head>');
    html = html.slice(0, head) + `<style id="poker-dc-marker-style">
.poker-room .player-pod > .poker-dc-marker {
  position:absolute; top:0; right:0; z-index:3; pointer-events:none;
  display:grid; place-items:center; box-sizing:border-box; width:17px; height:12px; max-height:50%;
  border:1px solid #ffa5b9; border-radius:6px; background:#ab214a; color:white;
  font:800 8px/1 system-ui,sans-serif;
}
.poker-room .player-pod > .poker-dc-marker + .poker-dealer-marker {
  max-width:50%; max-height:50%;
}
</style>` + html.slice(head);
  }
  if (html.includes('poker-seat-availability')) return html;
  const start=position('}, p.sitOut && (() => {')+3;
  const leave='"🚪 after hand")';
  const end=position(leave+', ch.gifts.filter(g => g.to === p.uid)')+leave.length;
  const status=html.slice(start,end);
  html=html.slice(0,start)+'desktopTable && seatStatus'+html.slice(end);
  const insert=position('    return React.createElement("div", {\n      key: p.uid,\n      className: "poker-seat ');
  html=html.slice(0,insert)+`    const seatStatus = React.createElement(React.Fragment,null,${status.trim()});\n`+html.slice(insert);
  const child=position(', godBadge), isMe && heroHandStatus')+', godBadge'.length;
  html=html.slice(0,child)+", !desktopTable && React.createElement('div',{className:'poker-seat-availability', dir:'ltr'},seatStatus)"+html.slice(child);
  const head=position('</head>');
  return html.slice(0,head)+'<link rel="stylesheet" href="assets/css/poker-mobile-seats.css?v='+version+'">'+html.slice(head);
}
module.exports={mobileSeats};
