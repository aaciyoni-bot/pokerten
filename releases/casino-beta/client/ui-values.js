export const EXTRA_GAMES={three:{name:'Three Card Poker',initial:['ante','pairPlus'],hero:3,mult:1},caribbean:{name:'Caribbean Stud',initial:['ante'],hero:5,mult:2},holdem:{name:'Casino Hold’em',initial:['ante','aaBonus'],hero:2,mult:2},blackjack:{name:'Blackjack',initial:['wager'],hero:2},baccarat:{name:'Baccarat',initial:['playerBet','bankerBet','tieBet'],hero:2}};
export const sharedGames=['ultimate','novo','russian',...Object.keys(EXTRA_GAMES)];
export const wagerKeys=g=>g==='ultimate'?['ante','trips']:g==='novo'?['ante','express','dealerBonus']:g==='russian'?['ante','express']:EXTRA_GAMES[g].initial;
export const openingTotal=(g,d)=>g==='ultimate'?2*d.ante+d.trips:Object.values(d).reduce((a,b)=>a+b,0);
export const bjScore=cs=>{let n=cs.reduce((a,c)=>a+(c.r===14?11:Math.min(10,c.r)),0),a=cs.filter(c=>c.r===14).length;while(n>21&&a-- >0)n-=10;return n};
export const emptyRoom=game=>({game,players:[],dealer:[],board:[],phase:'betting',turn:null,deadline:null,readyAt:null,visibleBoard:0,roundNo:0,version:0});
export const insuranceLimits=h=>h.insuranceLimits||{eligible:false,min:0,max:0};
