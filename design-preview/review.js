(()=>{
const h=React.createElement,noop=()=>{},key=location.search.slice(1),user=demoUser,club=demoClub
const tables=['NLH','Omaha 6','Omaha 7','Omaha 4','Pineapple'].map((gameType,i)=>({docId:'t'+i,id:'t'+i,type:'poker',clubId:'main',gameState:{phase:'waiting'},settings:{gameType,smallBlind:2,bigBlind:4,sb:2,bb:4,minBuyIn:100,maxBuyIn:400,maxPlayers:6},players:{}}))
const clubs=[club,{...club,id:'2',name:'Royal Nights',code:'234567'}]
const props={user,club,clubSettings:club,clubName:club.name,uid:user.uid,profile:user,username:user.name,onBack:noop,onLeave:noop,showToast:noop,onClubs:noop,onWorld:noop,onEnter:noop,ready:true,confirmed:true,tablesLoaded:true,clubs,tables,tournaments:[],myMems:clubs.map(c=>({...user,clubId:c.id,status:'approved'})),tab:'poker',setTab:noop,onManage:noop,onWallet:noop,onCashier:noop,onRanks:noop,onProfile:noop,onSettlement:noop}
let el
switch(key){
 case 'login':el=h(AuthView,props);break
 case 'clubs':el=h(ClubsView,props);break
 case 'pending':el=h(PendingView,props);break
 case 'profile':el=h(ProfileView,props);break
 case 'lobby':case 'ofc':case 'durak':case 'tours':el=h(LobbyView,{...props,tab:key==='lobby'?'poker':key});break
 case 'wallet':el=h(PlayerWallet,props);break
 case 'manage':case 'cashier':el=h(BackofficeView,{...props,cashierOnly:key==='cashier'});break
 case 'ranks':el=h(LeadersView,props);break
 case 'create':el=h(PokerCreateView,props);break
 case 'report':el=h(window.PokerClubculation.Office,props);break
 case 'daily':case 'spin':case 'scratch':el=h('div',{className:'ww-root w13'},h(WBonus,{kind:key,euro:true,preview:true,close:noop}));break
 default:el=h(WorldRewards477,props)
}
ReactDOM.createRoot(document.getElementById('root')).render(h('div',{className:'h-full w-full flex flex-col relative overflow-hidden pt-theme'},el))
})()
