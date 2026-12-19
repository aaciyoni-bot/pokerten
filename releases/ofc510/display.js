// Keep this view read-only. A hand result and a player's session stack are separate amounts.
const ptChipFmt510=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
function ofcChips510(n,sign=false){
 return Number.isFinite(n)?(sign&&n>0?'+':'')+ptChipFmt510.format(n||0).replace('-','−'):'—';
}
function ofcSessionLine510(start,amount){
 return 'Chinese Poker · '+(Number.isFinite(start)?'Start '+ofcChips510(start)+' → ':'')+'End '+ofcChips510(amount)+' chips';
}
function OfcSeat510({name,start,amount}){
 const h=React.createElement,a=ofcChips510(start),b=ofcChips510(amount);
 return h('div',{className:'pt510-seat',dir:'ltr','data-size':Math.max(a.length,b.length)>6?'long':'short'},
  h('strong',{title:name},name),
  h('div',{className:'pt510-stack','aria-label':'Session start '+a+' chips, current stack '+b+' chips'},
   h('div',null,h('small',null,'Start'),h('b',null,a)),h('i',{'aria-hidden':true},'›'),
   h('div',null,h('small',null,'Now'),h('b',null,b)),cardChips502(amount)));
}
function OfcNumber510({value,total=false}){
 const text=ofcChips510(value,true);
 return React.createElement('b',{className:total?'pt510-total':'pt510-row',dir:'ltr',
  'data-len':text.length>7?'xl':text.length>5?'lg':text.length>3?'md':'sm',
  'data-sign':value>0?'plus':value<0?'minus':'tie'},text);
}
function OfcExtras510({score,row,rake}){
 const h=React.createElement,items=[];
 if(row?.foul)items.push(h('span',{key:'foul',className:'pt510-foul'},'Foul'));
 if(score?.scoop)items.push(h('span',{key:'sweep'},'Scoop ',h('b',null,ofcChips510(score.scoop,true))));
 if(score?.adjust){
  const reason=rake>0&&Math.abs(rake+score.adjust)<.001?'Rake':rake>0&&score.adjust<0?'Net adj.':'Limit';
  items.push(h('span',{key:'adj',title:'Difference between row chips plus scoop and the settled amount, including any rake, stack limits or rounding'},reason+' ',h('b',null,ofcChips510(score.adjust,true))));
 }
 return items.length?h('div',{className:'pt510-extras'},...items):null;
}
function OfcTotal510({score}){
 const h=React.createElement;
 return h('div',{className:'pt510-net'},
  h('small',null,Number.isFinite(score?.total)?'Hand · Chips':'Before limits'),
  h(OfcNumber510,{value:score?.total??score?.raw,total:true}));
}
const ptRows510=[['top','Top'],['mid','Middle'],['bot','Bottom']];
function OfcReview510({people,rows,heroId,world,starts,scores,discards,rake,seal,mark}){
 const h=React.createElement, id=p=>world?p.id:p.uid;
 const peopleById=new Map(people.map(p=>[id(p),p]));
 const drawn=new Map(rows.map(row=>[id(row),row]));
 const ordered=[...people.filter(p=>drawn.has(id(p))).map(id),...rows.filter(r=>!peopleById.has(id(r))).map(id)];
 const hero=drawn.has(heroId)?heroId:null,others=ordered.filter(k=>k!==hero);
 function panel(k){
  const own=k===hero,p=peopleById.get(k),r=drawn.get(k),score=scores[k];
  const who=own?'You':p?.name||r.name||'Player';
  const source=world?{avatarSeed:p?.avatarSeed||'world-seat-'+k}:p||{avatarSeed:k};
  const face=r.resolved||p?.resolved||{};
  const award=seal(r,p);
  return h('section',{className:'pt510-board',key:k,'data-hero':own,'aria-label':own?'Your board':who+' board'},
   h('div',{className:'pt510-head'},
    h('div',{className:'pt510-identity'},
     h('img',{src:avatarUrl(source),alt:''}),
     h(OfcSeat510,{name:who,start:starts[k],amount:r.stack??p?.stack})),
    h(OfcTotal510,{score}),award),
   h(OfcExtras510,{score,row:r,rake}),
   h('div',{className:'pt510-grid'},...ptRows510.map(([key,label])=>{
    const value=score?.details?score[key]:null;
    const cards=r[key]||p?.[key]||[];
    return h('div',{className:'pt510-line',key,'data-line':key},
     h('div',{className:'pt510-label','aria-label':label+' '+ofcChips510(value,true)+' chips'},
      h('small',null,label),h(OfcNumber510,{value})),
     h('div',{className:'pt510-cards'},
      ...cards.map((c,i)=>{
       const resolved=c?.v===0&&face[c.id],shown=resolved||c;
       return h('div',{className:'w491-card',key:i,'aria-label':!shown||shown.hidden?'Hidden card':shown.v===0?'Joker':pt495Rank(shown)+' '+pt495Suit(shown)},
        h(Card495,{c:shown}),resolved&&h('span',{className:'pt495-resolved'},'★'));
      }),
      own&&key==='top'&&h(PrivateDiscards495,{cards:discards||[]})));
   })));
 }
 return h('div',{className:'pt510-review',dir:'ltr','data-count':others.length,'data-watch':!hero},
  h('div',{className:'pt510-others'},...others.map(panel)),
  hero&&mark,hero&&h('div',{className:'pt510-own'},panel(hero)));
}
function OfcHandBreakdown510({score}){
 const h=React.createElement;
 return score?.details?h('div',{className:'pt510-summary'},...ptRows510.map(([key,label])=>
  h('div',{key},h('small',null,label),h(OfcNumber510,{value:score[key]})))):null;
}
