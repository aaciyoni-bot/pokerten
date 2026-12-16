from pathlib import Path
import hashlib
root=Path(__file__).parent
def patch(js,html):
    assert hashlib.sha256(js).hexdigest()=='760220313c8f2f5102a5eaacbe466ad1636757476152c41e54d7db7cf285509f'
    assert hashlib.sha256(html).hexdigest()=='f6b704a0ea3b7a3d927adc1cdc9f5a0aa37264a75a58c72815ea5f6f46d4354b'
    s=js.decode()
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    edit('function nextRound(){', (root/'felt.js').read_text()+'\nfunction nextRound(){')
    edit("if(type==='new-hand'){nextRound();return true}","if(type==='new-hand'){return clearWorldHand()}")
    edit("if(!p||!lobbySeat&&room.phase!=='settled')return;","if(!p||!lobbySeat)return;")
    edit("const spot=document.querySelector('.bj-own .ring');if(spot)spot.innerHTML=chip(nextBet);","paintPlacement();")
    edit("else {nextBet=Number(b.dataset.wagerWorld);enableCues();playSound('chip')}","else {nextBet=Number(b.dataset.wagerWorld);enableCues();playSound('chip')}\n placed=false;")
    edit("!lobbySeat&&nextBet===lastBet","count>0&&!placed&&nextBet===lastBet&&side===previousSide")
    edit("if(newRound)count++;","if(newRound){count++;previousSide=side;placed=false}")
    edit("lobbySeat?'Select a chip and tap Deal'","lobbySeat?'Select a chip, tap the table, then Deal'")
    edit('<span class="bj-spot bj-own" role="img" aria-label="Selected chip"><span class="ring">\'+chip(nextBet)+\'</span></span>', '<button type="button" class="bj-spot bj-own" data-wager="wager" aria-label="Bet"><span class="ring">BET</span></button>')
    edit("if(!lobbySeat&&room.phase!=='settled'||wallet<nextBet*10","if(!lobbySeat||wallet<nextBet*10")
    edit("if(lobbySeat&&b.dataset.wager){","if(lobbySeat&&b.dataset.wager){")
    html=html.decode().replace('</head>','<style>'+(root/'felt.css').read_text()+'</style></head>')
    return s,html
if __name__=='__main__':
    p=Path('casino/world14.js')
    js,html=patch(p.read_bytes(),p.with_suffix('.html').read_bytes())
    p.write_text(js)
    p.with_suffix('.html').write_text(html)
