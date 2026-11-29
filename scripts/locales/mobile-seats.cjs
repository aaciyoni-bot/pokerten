'use strict';

// Reuse the seat's existing status elements, including its tournament and
// countdown rules. The phone plaque can move independently of the card anchor.
function mobileSeats(html, version) {
  if (html.includes('poker-seat-availability')) return html;
  function position(marker) {
    const i=html.indexOf(marker);
    if(i<0 || i!==html.lastIndexOf(marker)) throw Error('Seat presentation template changed: '+marker);
    return i;
  }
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
