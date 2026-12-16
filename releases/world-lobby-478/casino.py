from patch import read,art,replace,require
import hashlib
def generate(get):
    js=get('casino/world11.js')
    html=get('casino/world11.html')
    require(hashlib.sha256(js).hexdigest()=='4fb51b1ec2cfd81fa2d7ae4f3e92cd7d15c184d2154203b3820711b95ced2375','Unexpected casino script')
    require(hashlib.sha256(html).hexdigest()=='7fbb9c9c577a80ef34e101662ecae4251423e42059dcf2f365c6c26b098c72a1','Unexpected casino page')
    js=js.decode()
    js=replace(js,"const seats=Array.from({length:6},(_,i)=>occupiedSeat(i+1)).join('');","const seats='';")
    js=replace(js,"const fromPlayer='.shared-seat.you'","const fromPlayer='.hero-stack'")
    js=replace(js,"const progressBar='<div class=\"result-progress\" aria-hidden=\"true\"></div>';","const progressBar='';")
    i=js.index('function twentyOneStation(');j=js.index('function twentyOneLive(',i)
    js=js[:i]+"""function twentyOneStation(){
 return '<div class="bj-arc"><span class="bj-spot bj-own" role="img" aria-label="Selected chip"><span class="ring">'+chip(nextBet)+'</span></span></div>'
}
"""+js[j:]
    js=replace(js,"25:'#0e7a45'","25:'#0e7a45',100:'#222332',1000:'#7536ac'")
    js=replace(js,"'+fmt(n)+'</span></span>'}","'+(n===1000?'1K':fmt(n))+'</span></span>'}")
    js=js.replace('[25,10,5,1]','[1000,100,25,10,5,1]')
    js=replace(js,"'>'+fmt(n)+'</button>').join('');","' aria-label=\"'+fmt(n)+' WORLD chips\">'+chip(n)+'</button>').join('');")
    js=replace(js,"const bets=choices.map","const spot=document.querySelector('.bj-own .ring');if(spot)spot.innerHTML=chip(nextBet);\n const bets=choices.map")
    js=replace(js,"else nextBet=Number(b.dataset.wagerWorld);","else {nextBet=Number(b.dataset.wagerWorld);enableCues();playSound('chip')}")
    js=replace(js,"+sides+'<div>'+bets+'</div><div><button", "+sides+'<div class=\"world-chips\">'+bets+'</div><div><button")
    js=replace(js,"dock.className='az-dock shared-panel world-next';","dock.className='az-dock shared-panel world-next'+(game==='baccarat'?' has-sides':'');")
    html=html.decode()
    html=html[:html.index('.world-next.az-dock')]+read('casino.css')+'\n'+html[html.rindex('</style>'):]
    art['casino/world13.html']=replace(html,'world11.js','world13.js').encode()
    art['casino/world13.js']=js.encode()
    js=replace(js,"if(room.phase==='dealing')fly(fromPlayer,pot,stakeFor(p),'opening');","if(room.phase!=='settled')sendStack(fromPlayer,pot,stakeFor(p),'opening',0,610);")
    js=replace(js,"const receipt={back:now/100,prior:prior/100,lost:0,earned:0,legs:[]};","""const delta=cents(x.stake)+cents(x.net)===gross&&prior===0?cents(x.net)/100:0;
 const receipt={back:now/100,prior:prior/100,lost:Math.max(0,-delta),earned:Math.max(0,delta),legs:[]};""")
    js=replace(js,"'collect',35,530","'collect',230,900").replace("'payout',r.lost?420:90,610","'payout',r.lost?650:160,780").replace("'return',r.earned?(r.lost?1190:865):r.lost?740:440,760","'return',r.earned?(r.lost?1590:1100):r.lost?1170:490,860")
    js=replace(js,"const anchor=home?$('.table-bank'):$(pot);","const anchor=home?$('.table-bank'):$(bank);")
    js=replace(js,"if(!home&&route!=='payout')return;","if(!home&&route!=='collect')return;")
    js=replace(js,"const spot=h?activeChips(p,b,receipt):wagerSpots(bet?p:null);","""const committed=h?stakeFor(p):0;
 const spot=h&&committed>0?'<div class="table-stake world-pot">'+transferStack(committed)+'<b><small>Total bet</small>'+fmt(committed)+'</b></div>':h?activeChips(p,b,receipt):wagerSpots(bet?p:null);""")
    js=replace(js,'const home=destination===\'.hero-stack\';',"""const home=destination==='.hero-stack';
 if(route==='collect'||route==='return'){
  const pile=el.querySelector('.transfer-stack');
  if(pile)pile.animate([{opacity:1},{opacity:0}],{duration:180,delay:start+80,fill:'forwards'});
 }""")
    art['casino/world13.js']=js.encode()
    js=replace(js,"function chipScene(p,b,r){","let shownStake=0;\nfunction chipScene(p,b,r){")
    js=replace(js,"initialKey=dealKey;","initialKey=dealKey;shownStake=stakeFor(p);")
    js=replace(js," if(earlyPaid(p)&&!hideBonus(p)&&b?.key==='express'&&expressKey!==dealKey){",""" if(room.phase!=='settled'&&stakeFor(p)>shownStake){
  sendStack(fromPlayer,pot,stakeFor(p)-shownStake,'increase',0,510);
  shownStake=stakeFor(p);
 }
 if(earlyPaid(p)&&!hideBonus(p)&&b?.key==='express'&&expressKey!==dealKey){""")
    js=replace(js,"if(pile)pile.animate([{opacity:1},{opacity:0}]", "if(pile&&(route==='return'||!me()?.result?.payout))pile.animate([{opacity:1},{opacity:0}]")
    js=replace(js,"if(home&&route==='return'&&room.phase==='settled')playSound('chip');","""if(home&&route==='return'&&room.phase==='settled')playSound('chip');
  if(room.phase==='settled'&&(route==='return'||route==='collect'&&!me()?.result?.payout)){
   const spot=document.querySelector('.world-pot');
   if(spot)spot.querySelector('.transfer-stack')?.remove()
  }""")
    js=replace(js,"'+transferStack(committed)+'<b><small>Total bet", "'+(paidKey===dealKey?'':transferStack(committed))+'<b><small>Total bet")
    art['casino/world13.js']=js.encode()
