"""Patch the FIVE-O pot and entry art only, on assembled web or Android HTML."""
from pathlib import Path
import sys

ANCHOR = ".ft-table .ft-pot{color:#ffdd87}"
PREVIOUS = "pot>0&&h(CasinoChipStack,{amount:pot,scale:.56,unit:Math.max(1,t.stake/10),showLabel:false})"
TABLE = "function FiveTable({t,act,busy,notice,back,now}){"

CSS = """
/* FIVE-O entry and pot. Reuse the table's clay, foil and denomination colours. */
.ft-table .ft-pot .ft-piles{
  --disc-size:clamp(21px,min(8.8cqw,5.8cqh),44px);
  display:flex;position:relative;align-items:flex-end;gap:calc(var(--disc-size)*.09);
  flex:none;isolation:isolate;pointer-events:none
}
.ft-table .ft-pot .ft-piles .pt-chip-column{
  position:relative;display:block;flex:none;height:calc(var(--disc-size)*(.70 + var(--rise)))
}
.ft-table .ft-pot .ft-piles .pt-chip-column:before{
  content:"";position:absolute;inset:auto -8% -8% -8%;height:calc(var(--disc-size)*.6);
  background:radial-gradient(ellipse closest-side,#000b,#0005 72%,transparent)
}
.ft-table .ft-pot .ft-piles .pt-chip-disc::before{top:calc(var(--disc-size)*-.09)}
.ft-table .ft-pot .ft-piles .pt-chip-disc:not(:last-child)::after{content:none}
.ft-table .ft-pot .ft-piles .pt-chip-disc:last-child::after{
  inset:calc(var(--disc-size)*-.09) 0 calc(var(--disc-size)*.09);
  font:800 calc(var(--disc-size)*var(--chip-type-size))/1 Arial,sans-serif;
  letter-spacing:-.035em;color:#fff4d3;text-shadow:0 1px 1px #231503;
  font-variant-numeric:tabular-nums
}
.ft-table .ft-wait .ft-pot{flex-direction:column;gap:8px}
.ft-table .ft-wait .ft-pot .ft-piles{--disc-size:clamp(30px,min(15cqw,10cqh),80px)}
@media(min-aspect-ratio:6/5){
 .ft-table .ft-center .ft-pot .ft-piles{--disc-size:clamp(21px,min(6.1cqw,15cqh),65px)}
 .ft-table .ft-center .ft-pot{gap:clamp(4px,1cqh,12px)}
}
@media(max-height:430px) and (min-aspect-ratio:6/5){
 .ft-table .ft-wait .ft-pot{flex-direction:row}
}
"""

COMPONENT = """function FiveChipStacks({amount}){
 const h=React.createElement;
 // Two piles with uniform denominations so the top of each pile describes every chip below it.
 const piles={
  10:[[1,5],[5,1]],20:[[5,2],[10,1]],25:[[5,3],[10,1]],50:[[5,5],[25,1]],
  100:[[10,5],[25,2]],200:[[50,3],[25,2]],250:[[50,3],[100,1]],
  500:[[50,4],[100,3]],1000:[[100,5],[500,1]],2000:[[100,5],[500,3]],
  2500:[[500,3],[1000,1]],5000:[[500,4],[1000,3]],10000:[[500,4],[2000,4]],
  20000:[[1000,5],[5000,3]]
 }[amount];
 if(!piles)return h(CasinoChipStack,{amount,unit:1,showLabel:false});
 const total=piles[0][1]+piles[1][1];
 return h('span',{className:'pt-chip-stack',dir:'ltr'},
  h('span',{className:'pt-chip-rack ft-piles','aria-hidden':true,'data-chip-count':total},
   piles.map(([value,count],n)=>{
    const cents=value*100,face=pokerChipFaceLabel(cents),color=pokerChipColor(cents);
    return h('span',{key:n,className:'pt-chip-column',style:{'--rise':(count-1)*.11}},
     Array.from({length:count},(_,i)=>h('i',{key:i,className:'casino-chip pt-chip-disc',
      'data-chip-cents':cents,'data-chip-face':face,style:{
       '--disc-color':color,'--disc-angle':(n*19+i*31)%60+'deg',
       '--chip-lift':'calc(var(--disc-size)*'+(i*.11)+')',
       '--chip-type-size':face.length>2?.268:.345
      }})));
   })));
}
"""
def patch(text):
    if 'function FiveChipStacks(' in text:
        if COMPONENT not in text or ANCHOR+CSS not in text or PREVIOUS in text or "pot>0&&h(FiveChipStacks,{amount:pot})" not in text:
            raise ValueError("Conflicting FIVE-O chip changes")
        return text
    for token in (ANCHOR, TABLE, PREVIOUS, 'function pokerChipFaceLabel(', 'function pokerChipColor('):
        if text.count(token)!=1:
            raise ValueError('Ambiguous FIVE-O target '+token)
    return text.replace(ANCHOR,ANCHOR+CSS).replace(TABLE,COMPONENT+TABLE).replace(PREVIOUS,"pot>0&&h(FiveChipStacks,{amount:pot})")

def main(paths):
    if not paths: raise SystemExit("Pass the assembled web and/or Android index.html paths")
    edits=[]
    for p in map(Path,paths):
        old=p.read_bytes()
        new=patch(old.decode('utf8')).encode('utf8')
        edits.append((p,old,new))
    for p,old,new in edits:
        if p.read_bytes()!=old: raise RuntimeError("Concurrent changes to "+str(p))
        if new!=old:p.write_bytes(new)
        print(p,'FIVE-O chip artwork ready')
if __name__=='__main__': main(sys.argv[1:])
