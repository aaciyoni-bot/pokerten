from pathlib import Path
import subprocess,json,re,sys
for file in ['web-index.html','native-index.html']:
    s=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent).joinpath(file).read_text()
    wc=s.index('function WorldClubFelt('); pc=s.index('function PokerTable(')
    world=s[wc:pc]
    assert world.count("p.sitOutAt+600000-now")==1
    wm=re.search(r'\}, "☕ ", (\(!tour&&Number.isSafeInteger\(p.sitOutAt\).*?ptL518.t\("Sitting out"\))\), !p.sitOut && p.sitOutNext',world)
    cm=re.search(r'const leftMs = tableState.tournamentId.*?\}, "☕ ", (.*?)\, p.sitAuto',s[pc:],re.S)
    assert wm and cm
    cbody=cm.group(0).split('return React.createElement')[0]+'\nreturn '+cm.group(1)+';'
    js=r"""const assert=require('node:assert/strict'),data=JSON.parse(require('fs').readFileSync(0,'utf8')),N=1700000000000;
const ptL518={t:s=>s};
const wc=new Function('p','now','tour','ptL518','return '+data.world);
const cc=new Function('p','now','tableState','fixedLineup','ptL518','Date',data.club);
const p={isBot:true,operatorSitOut:true,sitOutAt:N};
for(const [ms,label] of [[0,'10:00'],[1000,'9:59'],[599000,'0:01'],[600000,'0:00']]){
 assert.equal(wc(p,N+ms,false,ptL518),label);
 assert.equal(cc(p,N+ms,{},true,ptL518,{now:()=>N+ms}),label);
}
assert.equal(wc(p,N,true,ptL518),'Sitting out');
assert.equal(cc(p,N,{tournamentId:'t'},true,ptL518,{now:()=>N}),'Sit out');
assert.equal(wc({},N,false,ptL518),'Sitting out');
"""
    subprocess.run(['node','-e',js],input=json.dumps({'world':wm.group(1),'club':cbody}).encode(),check=True)
    print(file,'actual countdown expressions at 10:00, 9:59, 0:01, 0:00 + tournament and missing timestamp passed')
