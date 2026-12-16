from pathlib import Path
import hashlib
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:55])
    return s.replace(a,b)
def report(raw):
    require(hashlib.sha256(raw).hexdigest()=='723d50884b7f82b961f2c01be8f81c818a59a78554d3a4ccbb981f875a64cfc1','Check report source')
    s=replace(raw.decode(),'  function PlayerSummary({',Path(__file__).with_name('pdf.js').read_text()+'\n  function PlayerSummary({\n    clubName,')
    s=replace(s,'      data: d,\n      userId: user.uid,\n      agent: agent,','      data: d,\n      clubName,\n      userId: user.uid,\n      agent: agent,')
    j=s.index('      className: "cc-paper"',s.index('  function PlayerSummary('))
    k=s.rindex('/*#__PURE__*/React.createElement("div", {',0,j)
    s=s[:k]+"""React.createElement(SummaryDownload,{clubId,clubName,userId,agent:selected?(agents.get(selected)||selected):'Entire club',period:summaryDates(start,end),casino,ready:hasActivity&&total!==null&&!editing}), """+s[k:]
    s=replace(s,"      document.addEventListener('visibilitychange', wake);","      if(!summary)document.addEventListener('visibilitychange', wake);")
    s=replace(s,"const wake = () => {\n        if (!document.hidden) load();","const wake = () => {\n        if (summary || !document.hidden) load();")
    s=replace(s,'      id: "cc-player-summary",','      ref: useSummaryPosition(JSON.stringify([clubId,userId,data.role,data.cycle.id,start,data.dateRange?.toAt,selected])),\n      id: "cc-player-summary",')
    return s.encode()
def patch(raw,native=False):
    return replace(raw.decode(),'src="assets/js/clubculation.js?v=463"','src="assets/js/clubculation-pdf-47821.js"').encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('../euro/confirmed.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('../euro/web').read_bytes()))
