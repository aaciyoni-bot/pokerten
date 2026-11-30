'use strict';

// Install the report route in the shared Web and native POKERTEN entry.
function clubculationEntry(html,version) {
  if(html.includes('data-clubculation-entry'))return html;
  function replaceOnce(before,after) {
    if(html.split(before).length!==2)throw Error('Clubculation entry marker changed: '+before.slice(0,55));
    html=html.replace(before,()=>after);
  }
  const settlementScript='<script src="assets/js/poker-settlement-ui.js?v=385"></script>';
  replaceOnce(settlementScript,settlementScript.replace('v=385','v='+version)+'\n<script src="assets/js/clubculation.js?v='+version+'"></script>');
  replaceOnce('</head>','<link rel="stylesheet" href="assets/css/clubculation.css?v='+version+'"></head>');
  const route="currentView === 'settlement' && activeClub && React.createElement";
  replaceOnce(route,`currentView === 'clubculation' && activeClub && React.createElement('div',{className:'club-admin scrollable-content aurora-bg'},
    canOpenBackoffice(effUser) ? React.createElement(window.PokerClubculation.Office,{
      key:JSON.stringify([activeClub.id,effUser.uid,effUser.role,effUser.status]), user:effUser,clubId:activeClub.id,clubName:activeClub.name,call:pokerCommand,onBack:()=>changeView('backoffice')
    }) : React.createElement('div',{role:'alert',className:'p-4'},'Club manager or agent access is required. ',React.createElement('button',{type:'button',onClick:()=>changeView('lobby')},'Back to lobby'))), `+route);
  // Keep the shared navigation and show a plain profile avatar in the report.
  const profileImage="'aria-label':'My profile'},React.createElement('img',{src:avatarUrl(user),alt:''}),";
  replaceOnce(profileImage,profileImage+"currentView!=='clubculation' && ");
  const action="cashierOnly: currentView === 'cashier',";
  replaceOnce(action,action+"\n    onClubculation: () => changeView('clubculation'),");
  replaceOnce("function BackofficeView({\n  cashierOnly", "function BackofficeView({\n  onClubculation,\n  cashierOnly");
  const nav="React.createElement('nav',{className:'management-tabs','aria-label':'Management navigation'},";
  replaceOnce(nav,nav+"\n  canOpenBackoffice(user)&&onClubculation&&React.createElement('button',{type:'button','data-clubculation-entry':true,onClick:onClubculation},'CLUBCULATION'),");
  const initial="const [currentView, setCurrentView] = useState('auth');";
  replaceOnce(initial,initial+"\n  const openClubReports=useRef(new URLSearchParams(location.search).get('workspace')==='clubculation');");
  const entered="setActiveClubState(club);\n      changeView('lobby');";
  replaceOnce(entered,"setActiveClubState(club);\n      const target=openClubReports.current?'clubculation':'lobby';\n      openClubReports.current=false;\n      changeView(target);");
  // An explicit browser launch opens the club selector, even with a saved table.
  const resume='if (resumedRef.current || !dbUser || dbUser.status';
  replaceOnce(resume,"if (openClubReports.current && dbUser) resumedRef.current=true;\n    "+resume);
  return html;
}
module.exports={clubculationEntry};
