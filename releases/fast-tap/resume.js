function SeatReturnCard({id,title,stack,away,tournament,open,leave,busy=false}) {
 const h=React.createElement;
 const hasStack=stack!=null && stack!=='' && Number.isFinite(Number(stack));
 const status=tournament?'Tournament table':away?'Sitting out':'Seat reserved';
 const resume=()=>{if(!busy) open()};
 return h('div',{className:'pt-resume cursor-pointer'+(leave?'':' pt-resume-only'),dir:'ltr',
   'data-resume-table':id,role:'group','aria-label':title,'aria-busy':busy,onClick:resume},
   h('span',{className:'pt-resume-picture','aria-hidden':true}),
   h('span',{className:'pt-resume-copy'},
    h('span',{className:'pt-resume-title',title},title),
    h('span',{className:'pt-resume-meta'},status,
      tournament&&away?' · Sitting out':null,
      !tournament&&hasStack?h(React.Fragment,null,' · ',h('span',null,'Stack ',h('b',null,formatShort(Number(stack))))):null)),
   h('button',{type:'button',className:'pt-resume-go',disabled:busy,'aria-label':'Return to table '+title},
     h('span',null,'Return to table',h('i',{className:'fa-solid fa-chevron-right','aria-hidden':true}))),
   leave&&h('button',{type:'button',className:'pt-resume-exit',disabled:busy,title:'Leave table',
    'aria-label':'Leave table '+title,onClick:e=>{e.stopPropagation();leave()}},
    h('i',{className:'fa-solid fa-xmark','aria-hidden':true})));
}
function worldSeatReturn(state,send,busy) {
 const seat=state.seat;
 const spec=(state.tables||[]).find(t=>seat.pool && t.pool===seat.pool);
 const game=spec?.game;
 const title=game==='DURAK' ? 'Durak · '+(spec.variant==='perevodnoy'?'Transfer':'Classic')+(spec.deckSize?' '+spec.deckSize:'')
   : game==='OFC' ? 'Chinese Poker'+(spec.point?' · '+formatShort(spec.point)+' / point':'')
   : game&&spec.sb>0&&spec.bb>0 ? game+' · '+formatShort(spec.sb)+'/'+formatShort(spec.bb) : seat.table||game||'WORLD';
 return React.createElement('div',{className:'pt-world-resume'},React.createElement(SeatReturnCard,{
   id:seat.id,title,stack:seat.stack,busy,open:()=>send('table',{seatId:seat.id})
 }));
}
