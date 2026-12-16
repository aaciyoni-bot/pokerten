import base64,hashlib,re
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:45])
    return s.replace(a,b)
from pathlib import Path
def read(n):return (Path(__file__).parent/n).read_text()
def patch(raw,native=False):
    s=raw.decode()
    i=s.index('function WorldDailyWheel(');j=s.index('function WorldBoxBonus(',i)
    part=s[i:j]
    part=replace(part,'function WorldDailyWheel({preview,claim,close}){',"""const euroWheel=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26].map(n=>n===0?100000:n*1000);
function WorldDailyWheel({preview,claim,close,euro}){
 const wPrizes=euro?euroWheel.slice().sort((a,b)=>a-b):[500,1000,2500,5000,25000,100000];""")
    part=replace(part,'worldRotor(surface.current)','worldRotor(surface.current,euro)')
    part=replace(part,'function worldRotor(canvas)','function worldRotor(canvas,euro)')
    part=replace(part,'const slots=[','const slots=euro?euroWheel:[')
    part=replace(part,"g.font='bold 25px Arial'","g.font=euro?'bold 23px Arial':'bold 25px Arial'")
    part=replace(part,'g.fillText(fmt(n),0,0,65)','g.fillText(fmt(n),0,0,65)')
    part=replace(part,"if(Math.cos(a)<0)","if(Math.cos(a)<-.0001)")
    part=replace(part,"await claim('spin')","await claim('spin',euro)")
    s=s[:i]+part+s[j:]
    i=s.index('function WorldRewards477(');j=s.index('function WorldPractice(',i)
    part=s[i:j]
    part=replace(part,"async function invoke(op){","async function invoke(op,euro=false){")
    part=replace(part,"window.fb.fx('pkWorld',{op})","window.fb.fx('pkWorld',euro?{op,wheel:37}:{op})")
    part=replace(part,"async function claim(kind){","async function claim(kind,euro=false){")
    part=replace(part,"after=await invoke(kind)","after=await invoke(kind,euro)")
    part=replace(part,"kind==='spin'?wPrizes:","kind==='spin'?(euro?euroWheel:wPrizes):")
    part=replace(part,'show({kind,preview:!!s})','show({kind,preview:!!s,euro:wallet.spinWheel===37})')
    s=s[:i]+part+s[j:]
    s=replace(s,"'Spin: 500 (40%),","wallet?.spinWheel===37?'Spin: 37 equal chances (1/37 each). 1–36 pay 1,000 × the number. Zero pays 100,000 WORLD chips.':'Spin: 500 (40%),")
    return s.encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('../spin/live.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('../spin/web').read_bytes()))
