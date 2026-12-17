const demoGames=['ultimate','novo','russian','blackjack','holdem','three','caribbean','baccarat']
const demoUser={uid:'preview',id:'preview',name:'Alex Morgan',username:'Alex Morgan',avatarSeed:'av3d:1',photo:'assets/avatars/av-designer.webp',balance:12500,chips:12500,role:'owner',playerId:'P123456789'}
const demoClub={id:'main',name:'Silver Bay',code:'123456',clubNumber:'123456',ownerUid:'preview',memberCount:84}
window.__club=demoClub
const demoWorld={balance:12500,claims:{spin:Date.now()-82485000},country:'IL',hands:18,spinWheel:37,playVersion:1,eventInfo:{phase:'registering',count:42},casinoGames:demoGames,casinoBets:[1,5,10,25,100,1000],tables:[2,5,10,25].flatMap(sb=>['NLH','PLO6','PLO7','PLO4','PLO5'].map(game=>({pool:game+sb,id:game+sb,game,sb,bb:sb*2,count:0,capacity:game==='PLO7'?5:6,min:sb*50,max:sb*200})))}
const mockReply=async (name,arg)=>name==='pkCasinoBetaGate'?{clubId:arg.clubId,version:1,balanceMode:'isolated',enabled:true}:name==='pkWorld'?{...demoWorld,serverNow:Date.now()}:{records:[],rows:[],users:[],players:[],hasMore:false,accounting:{players:{preview:{balance:12500}}},wallet:{bonus:0}}
window.fb=new Proxy({auth:{currentUser:demoUser},fx:mockReply,db:{},onSnapshot:()=>()=>{},collection:()=>({}),query:()=>({}),doc:()=>({})},{get:(o,k)=>o[k]||(()=>Promise.resolve({docs:[],data:()=>({})}))})
window.tailwind={}
if(innerWidth>=900&&innerWidth/innerHeight>=1.2&&!/Mobile|Android|iPhone/.test(navigator.userAgent))document.documentElement.classList.add('pt-desktop')
window.addEventListener('popstate',event=>window.ptWorldCasinoHistory?.(event))
