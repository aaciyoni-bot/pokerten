"""Reuse the club poker chip renderer in compact card-table displays and public pots."""
import hashlib
from pathlib import Path
import sys

CHIP_HASH='4ffde1205eebbc7e8c465546bcc540853d0f1b61433e8672398350b004c3bf08'
MARKER='<style id="pt502-amounts">'
HELPER="""// Only the visual marker. Balances and pot labels keep their own formatting.
function cardChips502(amount,kind='compact',unit=1){
 const h=React.createElement;
 return h('span',{className:'pt502-amount pt502-'+kind,dir:'ltr','aria-hidden':true},
  amount>0&&h(CasinoChipStack,{amount,scale:kind==='pot'?.78:kind==='stock'?.55:.16,showLabel:false,unit}));
}
"""
CSS="""
.pt502-amount{display:inline-flex;vertical-align:middle;align-items:center;justify-content:center;pointer-events:none;flex:none;line-height:0}
.pt502-amount.pt502-compact{height:1.24em}
.pt502-amount.pt502-stock{height:20px;margin-right:4px}
.pt502-amount.pt502-pot{margin-right:8px}
.pt502-amount:empty{margin:0}
.w491-nameplate>.pt502-balance{display:flex;flex-flow:row-reverse wrap;justify-content:center;align-items:center;column-gap:4px;row-gap:3px;line-height:1.5;overflow-wrap:anywhere}
#root .w491-board .w491-nameplate:has(.pt502-balance){max-width:min(100%,132px)}
#root .w491-nameplate:has(.pt502-balance){grid-template-columns:minmax(0,1fr)}
@media(max-width:410px){
 .durak-room .durak-stock:has(.pt502-stock){gap:6px;font-size:11px}
 .durak-room .durak-stock .pt502-stock{margin-right:2px}
}
"""

def single(s,a,b):
    if s.count(a)!=1:raise ValueError('Unexpected count for '+a[:76])
    return s.replace(a,b,1)

def patch(s,chip_css):
    if hashlib.sha256(chip_css).hexdigest()!=CHIP_HASH:raise ValueError('Unknown poker-chip-stacks.css')
    painter=chip_css.decode().split('.poker-room .pt-chip-sum {')[0].replace('.poker-room ','.pt502-amount ')
    style=MARKER+'\n'+painter+CSS+'</style>\n'
    mods=[
       ('<style id="world-games491">',style+'<style id="world-games491">'),
       ('function WorldCardRoom491(',HELPER+'function WorldCardRoom491('),
       ("h('span',null,'◈ ',fmt(p.stack))","h('span',{className:'pt502-balance'},fmt(p.stack),cardChips502(p.stack))"),
       ("h('b',null,'Pot '+fmt(t.pot))","h('b',null,cardChips502(t.pot,'pot',cards?1:(t.bb||2)/2),'Pot '+fmt(t.pot))"),
       ("h('span',null,'Pot ',h('b',null,formatShort(T.pot||0)))","h('span',null,cardChips502(T.pot,'stock'),'Pot ',h('b',null,formatShort(T.pot||0)))"),
       ("h('i', {className: isSeated ? 'fa-solid fa-coins' : 'fa-regular fa-eye', 'aria-hidden':true})",
        "isSeated ? cardChips502(me.stack) : h('i',{className:'fa-regular fa-eye','aria-hidden':true})"),
       ('"💰 ", formatMoney(me.stack || 0)',"cardChips502(me.stack), ' ', formatMoney(me.stack || 0)"),
       ('"💰 stack ", formatMoney(r.stack)',"cardChips502(r.stack), ' stack ', formatMoney(r.stack)"),
       ('"💸 chips taken: ", formatMoney(-r.money)',"cardChips502(-r.money), ' chips taken: ', formatMoney(-r.money)"),
    ]
    if MARKER in s:
        for _,replacement in mods:
            if s.count(replacement)!=1:raise ValueError('Partial compact chip installation')
        return s
    for a,b in mods:s=single(s,a,b)
    return s

def update(path):
    f=Path(path)
    css=(f.parent/'assets/css/poker-chip-stacks.css').read_bytes()
    original=f.read_bytes()
    result=patch(original.decode(),css)
    if patch(result,css)!=result:raise ValueError('Non-idempotent table patch')
    if result.encode()!=original:f.write_bytes(result.encode())
    print('Card-table chips verified',f)
if __name__=='__main__':
    if not sys.argv[1:]:raise SystemExit('Pass one or more index.html paths.')
    for p in sys.argv[1:]:update(p)
