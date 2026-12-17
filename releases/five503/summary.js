// Per-device ledger of matches we saw finish. This view cannot issue a game action.
function FiveSummary503({s,lobby=false,opponent,roundKey}){
 const h=React.createElement,dialog=React.useRef(null);
 const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
 const sign=n=>n>0?'+'+num(n):n<0?'−'+num(-n):'0';
 const tone=n=>n>0?' fs-plus':n<0?' fs-minus':'';
 const icon=n=>h('i',{className:'fa-solid fa-'+n,'aria-hidden':true});
 React.useEffect(()=>{dialog.current?.close()},[s?.id,s?.match,roundKey]);
 if(!s||s.stale)return null;
 const open=()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal()};
 const tally=s.wins+' – '+s.losses;
 const current=s.ended?'End':s.reserved?'Available':'Now';
 const ends=s.phase==='done'||s.ended;
 const totals=()=>h('div',{className:'fs-money'+(num(s.start).length+num(s.balance).length+sign(s.net).length>20?' fs-dense':'')},
  h('div',null,h('small',null,s.partial?'Tracked from':'Start'),h('strong',{className:'fs-start'},num(s.start))),
  h('div',null,h('small',null,current),h('strong',{className:'fs-current'},num(s.balance))),
  h('div',null,h('small',null,'Net'),h('strong',{className:'fs-net'+tone(s.net)},sign(s.net))));
 const summary=h('button',{className:'ft-session'+(lobby?' fs-recent':''),type:'button',onClick:open,'aria-haspopup':'dialog',
  'aria-label':(lobby?'Last session':'Session')+', '+s.wins+' wins, '+s.losses+' losses, '+s.draws+' draws. Start '+num(s.start)+', '+current+' '+num(s.balance)+', net '+sign(s.net)+' chips. Open match history.'},
  lobby?h('span',{className:'fs-last'},icon('clock-rotate-left'),' Last session'):totals(),
  h('span',{className:'fs-link'},h('small',null,lobby?'Wins':s.partial?'Tracked wins':'Session wins'),h('b',null,tally,s.draws>0&&h('em',null,' · '+s.draws+'D'))),
  lobby&&h('b',{className:'fs-gain'+tone(s.net)},sign(s.net)+' chips'),icon('chevron-right'));
 const modal=h('dialog',{ref:dialog,className:'ft-history',dir:'ltr','aria-label':'FIVE-O session history',
   onKeyDown:e=>{if(e.key==='Escape')e.stopPropagation()},onClick:e=>{if(e.target===e.currentTarget)dialog.current.close()}},
  h('div',{className:'fs-sheet'},
   h('header',null,h('div',null,h('small',null,'FIVE-O  /  '+(s.bestOf===3?'BEST OF 3':'SINGLE')),h('h2',null,lobby?'Last session':'Session history')),
    h('button',{type:'button',onClick:()=>dialog.current.close(),'aria-label':'Close session history'},icon('xmark'))),
   h('div',{className:'fs-duo'},
    h('b',null,'You'),h('strong',null,tally),h('b',{dir:'auto'},opponent||'Opponent')),
   h('div',{className:'fs-count'},'Wins · '+s.played+(s.played===1?' match':' matches')+' · '+s.draws+(s.draws===1?' draw':' draws')),
   h('section',{className:'fs-chips'},h('div',null,icon('coins'),' Your chips'),totals(),
    s.reserved>0&&!ends&&h('p',null,num(s.reserved)+' in play · counted in net when this match ends.')),
   s.partial&&h('p',null,'Partial history. Only matches recorded here count toward wins and net.'),
   s.history.length?h('div',{className:'fs-scroll'},h('table',null,
    h('thead',null,h('tr',null,...['Game',s.bestOf===3?'Rounds':'Columns','Net','Balance'].map(c=>h('th',{key:c,scope:'col'},c)))),
    h('tbody',null,...s.history.slice().reverse().map(row=>h('tr',{className:'fs-row',key:row.match},
     h('td',null,h('span',null,'#'+row.match+' '),h('b',{className:tone(row.net)},row.net>0?'Win':row.net<0?'Loss':'Draw')),
     h('td',null,row.score.join(' – ')),h('td',{className:tone(row.net)},sign(row.net)),h('td',null,num(row.after))))))):
    h('p',null,'The first result will appear here after the match.'),
   h('small',{className:'fs-foot'},(s.played>s.history.length?'Latest '+s.history.length+' results · ':'')+'Saved on this device · Entry '+num(s.stake)+' chips')));
 return h(React.Fragment,null,summary,ReactDOM.createPortal(modal,document.getElementById('root')));
}
