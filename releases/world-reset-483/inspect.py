from pathlib import Path
s=Path('casino/world14.js').read_text()
for tag in ['function ultimateStation(', 'function drawStation(', 'function baccaratStation(', 'function novoStation(', 'function studStation(', 'function stakeFor(', 'function afterResult(', 'function wagerSpots(', 'function nextRound(', 'function render(', 'function schedule(', 'function updateClock(', 'function transact(', 'function send(', 'function emptyRoom(']:
 i=s.find(tag)
 if i>=0:print('BLOCK',s[i:min(i+2100,s.find('\nfunction ',i+10))])
