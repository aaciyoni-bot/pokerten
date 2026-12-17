"""Use the active club poker renderer for casino chips. Run on either client root."""
from pathlib import Path
import hashlib
import re
import subprocess
import sys

PINS = {
  'assets/css/poker-chip-stacks.css': {'4ffde1205eebbc7e8c465546bcc540853d0f1b61433e8672398350b004c3bf08'},
  'casino/table.html': {'5342dc831c634625dc76b43e696ba70c412f56540fae052afaa27af0d068650c'},
  'casino/world483.html': {'bf5b08b9d3041b97eddad97386105fa466318226b643283722222ce2c82e0c0c'},
  'casino/table.js': {'94aaa703eded54a53f8c9ddaac2150983d146ecfee5f7e4680f092b8b6f99d99',
                      'ffa70d1f1c87573d9fe7eb65a1f278171903cd490641966420c2a7950a522813'},
  'casino/world483.js': {'5ee486ec40e61aedbc01d37da74fe451ded756b4a65dd0ce3a50ae8c99fc41bc'},
}
FILES = [p for p in PINS if p.startswith('casino/')]
STYLE = """
<link rel="stylesheet" href="../assets/css/poker-chip-stacks.css?v=433-4ffde1205eeb">
<style id="pt-casino-chips-502">
/* All discs are painted by the club poker stylesheet. The wrapper preserves each original button and ring. */
body.shared-mode .poker-room.pt-casino-chip{
 display:inline-flex;flex:none;justify-content:center;align-items:center;vertical-align:middle;
 pointer-events:none;--disc-size:var(--chip-size,41px);isolation:isolate;
}
body.shared-mode .poker-room.pt-casino-chip.pt-single{
 width:var(--disc-size);height:var(--disc-size);
}
body.shared-mode .poker-room.pt-casino-chip.transfer-stack{
 --disc-size:min(20.14px,var(--chip-size,32px),calc(2 * var(--chip-size,32px) / var(--pt-width)));
}
body.shared-mode .poker-room.pt-casino-chip .pt-chip-rack{
 width:calc(var(--disc-size)*var(--pt-width));height:calc(var(--disc-size)*var(--pt-height) + var(--pt-offset));
}
/* Override inherited casino spot dimensions, shadows and halo styles on the discs only. */
body.shared-mode .poker-room.pt-casino-chip .pt-chip-column>.casino-chip.pt-chip-disc{
 width:var(--disc-size);height:calc(var(--disc-size)*.61);aspect-ratio:auto;filter:none;
 box-shadow:inset 0 -1px 0 #19101494,0 1px 1px #1219248a;
}
body.shared-mode .gold-chip:has(.pt-casino-chip){background:none;box-shadow:none;--chip-size:1em}
/* Keep each existing bank indicator in place; these are decorative, not amounts. */
body.shared-mode .azure-layout .az-bank .table-bank .hero-stack::before,
body.shared-mode .shared-seat.you .seat-info>span::before{
 --disc-angle:0deg;--disc-color:#2675cb;border:0;transform:scaleY(.61);
 /* club-face */
 box-shadow:inset 0 1px #fff1cc54,0 2px 0 #143e73,0 3px 2px #1219248a;
}
</style>
"""
# Single denominations and spots have no separate amount label. Preserve their exact value.
# Transfers, the pot and payouts have a separate amount label and use the entire club stack.
PAINT = r"""
function ptCasinoRack(amount,single){
 const cents=Math.round(Number(amount)*100);
 if(!Number.isSafeInteger(cents)||cents<=0)return '';
 const values=single?[cents]:pokerChipValues(amount,1);
 const columns=Math.ceil(values.length/8),height=Math.ceil(values.length/columns);
 let piles='';
 for(let n=0;n<columns;n++){
  const start=Math.floor(n*values.length/columns),end=Math.floor((n+1)*values.length/columns);
  const discs=values.slice(start,end).reverse();
  piles+='<span class="pt-chip-column" style="left:calc(var(--disc-size)*'+(n*.68)+');bottom:'+((n%2)*1.5)+'px">';
  for(const [i,value] of discs.entries()){
   const label=pokerChipFaceLabel(value);
   const lines=label.length<=5?[label]:[label.slice(0,Math.ceil(label.length/2)),label.slice(Math.ceil(label.length/2))];
   const typeSize=Math.min(lines.length===1?.415:.226,1.24/lines[0].length);
   piles+='<span class="casino-chip pt-chip-disc" data-chip-cents="'+value+'" data-chip-face="'+lines.join('&#10;')+'" style="--disc-color:'+pokerChipColor(value)+';--disc-angle:'+((n*19+i*31)%60)+'deg;--chip-lift:calc(var(--disc-size)*'+(i*.12)+');--chip-type-size:'+typeSize+'"></span>';
  }
  piles+='</span>';
 }
 return '<span class="pt-casino-chip poker-room '+(single?'pt-single':'transfer-stack')+'" aria-hidden="true" dir="ltr" style="--pt-width:'+(1+(columns-1)*.68)+';--pt-height:'+(height*.12+.52)+';--pt-offset:'+(columns>1?2:0)+'px">'+
  '<span class="pt-chip-rack" data-chip-count="'+values.length+'">'+piles+'</span></span>';
}
function transferStack(amount){return ptCasinoRack(amount,false)}
"""
LANDSCAPE = """
/* In a shallow WORLD dock the chip row otherwise requires a vertical scroll, especially in Baccarat. */
@media (min-width:510px) and (min-aspect-ratio:11/10) and (max-height:720px){
 #shared-app .az-dock.world-next{
  display:grid!important;grid-template-columns:33fr 47fr 20fr;grid-template-rows:1fr;
  align-items:stretch;gap:2px 6px;padding:2px 5px!important;
 }
 #shared-app .az-dock.world-next.has-sides{grid-template-rows:2fr 3fr}
 #shared-app .az-dock.world-next>div{min-width:0;text-align:center}
 #shared-app .az-dock.world-next .world-net{grid-column:1;grid-row:1;font-size:clamp(10px,1.45cqw,14px);line-height:1.08}
 #shared-app .az-dock.world-next.has-sides>div:nth-child(2){grid-column:1;grid-row:2;gap:3px}
 #shared-app .az-dock.world-next.has-sides button[data-side-world]{height:100%;font-size:clamp(10px,1.7cqw,15px)}
 #shared-app .az-dock.world-next .world-chips{grid-column:2;grid-row:1/-1;padding:0;--d:clamp(30px,min(7.05cqw,90cqh),58px)}
 #shared-app .az-dock.world-next>div:last-child{grid-column:3;grid-row:1/-1}
 #shared-app .az-dock.world-next .world-deal{font-size:clamp(11px,1.75cqw,16px);min-height:min(40px,88cqh)}
}
"""

def sha(data):
    return hashlib.sha256(data).hexdigest()

def one(s,old,new):
    if s.count(old)!=1:raise ValueError('Unexpected source: '+old[:60])
    return s.replace(old,new,1)

def read_helpers(root):
    text=(root/'index.html').read_text()
    src=text[text.index('function pokerChipValues('):text.index('// Select exact denominations on a common tournament scale')]
    src+=text[text.index('function pokerChipColor('):text.index('function CasinoChipStack(')]
    if sha(src.encode())!='2baf65527d5cb3d0c782b2267765fc5763b6b07757c27f188a2f6f3c3ddb3297':
        raise ValueError('Unexpected player chip functions')
    return src

def js(s,helpers):
    old=s[s.index('// A bounded stack is visual shorthand;'):s.index('function receiptSpot(')]
    s=one(s,old,helpers+PAINT)
    s=one(s,re.search(r'function chip\(n\)\{[^\n]+',s)[0], 'function chip(n){return ptCasinoRack(n,true)}')
    s=one(s,re.search(r'chip\(\[[0-9,]+\]\.find\(a=>a<=n\)\|\|1\)',s)[0],'transferStack(n)')
    s=one(s,"""const chipIcon='<i class="gold-chip" aria-hidden="true"></i>';""",
          """const chipIcon=n=>'<i class="gold-chip" aria-hidden="true">'+chip(n)+'</i>';""")
    s=one(s,'+chipIcon+fmt(amount)', '+chipIcon(amount)+fmt(amount)')
    s=one(s,'+chipIcon+type+', '+chipIcon(table.min)+type+')
    subprocess.run(['node','--input-type=module','--check'],input=s.encode(),check=True)
    return s

def main(root):
    original={p:(root/p).read_bytes() for p in PINS}
    if all(sha(buf) in PINS[p] for p,buf in original.items()):
        helpers=read_helpers(root)
        css=original['assets/css/poker-chip-stacks.css'].decode()
        grain=re.search(r'--pt-chip-grain:[^\n]+',css)[0]
        face=css[css.rindex('    background:',0,css.index('.poker-room .pt-chip-disc::after')):]
        style=one(STYLE,'/* club-face */',grain+'\n'+face[:face.index('    box-shadow:')])
        changes={}
        for name in ('table','world483'):
            f='casino/'+name+'.js'
            g='casino/'+name+'.html'
            if name=='world483':style=one(style,'</style>',LANDSCAPE+'</style>')
            after=js(original[f].decode(),helpers).encode()
            changes[f]=after
            doc=one(original[g].decode(),'</head>',style+'</head>')
            old=name+'.js'+('?v=47811' if name=='table' else '')
            changes[g]=one(doc,'src="'+old+'"','src="'+name+'.js?v=502-'+sha(after)[:12]+'"').encode()
        assert set(changes)==set(FILES)
        for p,data in changes.items():
            assert (root/p).read_bytes()==original[p]
            (root/p).write_bytes(data)
            print(p,sha(data))
    else:
        raise ValueError('Unknown casino version: '+str([p for p,data in original.items() if sha(data) not in PINS[p]]))

if __name__=='__main__':
    main(Path(sys.argv[1]))
