window.calls=[];
Object.assign(demoWorld,{worldFeatures:{cards:1,tournaments:1}});
const baseTables=demoWorld.tables.slice(),cardRows=[
 {pool:'DURAK36C-100',id:'DURAK36C-100-1',game:'DURAK',family:'card',deckSize:36,variant:'classic',buyIn:100,sb:100,bb:100,min:100,max:1000,capacity:4,count:1,phase:'idle'},
 {pool:'OFC-5',id:'OFC-5-1',game:'OFC',family:'card',point:5,sb:5,bb:5,min:500,max:5000,capacity:3,count:1,phase:'idle'}
];
const tourRows=[
 {id:'event-nlh',eventKey:'nlh-100',title:'WORLD NLH 100',game:'NLH',buyIn:100,phase:'registering',startStack:30000,count:2,capacity:180,seatsPerTable:8,prizePool:200},
 {id:'event-plo',eventKey:'plo4-100',title:'WORLD Omaha 100',game:'PLO4',buyIn:100,phase:'registering',startStack:30000,count:4,capacity:180,seatsPerTable:8,prizePool:400}
];
let seat=null,table=null,reg=false,event=null;
const original=window.fb.fx;
window.fb.fx=async(name,i)=>{
 if(name!=='pkWorld')return original(name,i);
 window.calls.push(i);
 const card=(v,suit)=>({id:String(v)+suit,v,suit,val:String(v)});
 const makeTable=pool=>({kind:'card',game:pool.startsWith('DURAK')?'DURAK':'OFC',variant:'classic',deckSize:36,buyIn:100,point:5,pool,phase:'idle',version:'0',players:[{id:'me',index:0,me:true,name:'You',stack:500,ready:false,top:[],mid:[],bot:[]},{id:'other',index:1,name:'Other',stack:500,top:[],mid:[],bot:[],cardCount:6}],ready:true,turn:false,stock:24,trump:null,pairs:[],cards:[],pending:[]});
 if(i.op==='join'){seat={id:'me',pool:i.pool,table:i.pool+'-1'};table=makeTable(i.pool)}
 if(i.op==='table'&&i.action==='ready'){table={...table,phase:'card',turn:true,turnId:'me',attackerId:'me',defenderId:'other',deadline:Date.now()+25000,version:'1',need:5,cards:[card(6,'♠'),card(7,'♠')],pending:[card(2,'♠'),card(3,'♥'),card(4,'♣'),card(5,'♦'),card(6,'♥')],players:table.players};}
 if(i.op==='mtt'&&i.action==='register'){reg=true;event={...tourRows.find(e=>e.eventKey===i.eventKey),registered:true}}
 return {...demoWorld,seat,registered:reg,serverNow:Date.now(),
 tables:i.op==='lobby'?(i.cardVersion===1?[...baseTables,...cardRows]:baseTables):undefined,
 table:i.op==='table'?table:undefined,events:i.op==='mttList'?tourRows:undefined,eventInfo:i.op==='mtt'?event:undefined};
}
