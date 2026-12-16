from pathlib import Path
import hashlib
def sha(b):return hashlib.sha256(b).hexdigest()
def replace(s,a,b):
    if s.count(a)!=1:raise ValueError(a[:70])
    return s.replace(a,b)
def web(raw):
    if sha(raw)!='e2450c063655f505d2bfd20d11a7795ae22da36eb8c8ff4bf87168aab36171e4':raise ValueError('Unexpected web shell')
    s=replace(raw.decode(),'name="app-version" content="478"','name="app-version" content="479"')
    s=replace(s,'app-update.js?v=478','app-update.js?v=479')
    return replace(s,'clubculation-names-47823.js','clubculation-479.js').encode()
def report(raw):
    if sha(raw)!='d66947339235eaf66342817a110f6f20b64fda1da17ff9cd97efc483d8a5ea84':raise ValueError('Unexpected report')
    s=raw.decode()
    s=replace(s,'  function PlayerSummary({','  function PlayerSummary({\n    prefetched,')
    s=replace(s,'const dated=casinoBooks.usePeriod(data,clubId,userId,interval);',"""const early=!!(prefetched?.owner&&data.role==='owner'&&interval&&
      prefetched.fromAt===interval.fromAt&&prefetched.toAt===interval.toAt&&data.readOnly);
    const fallback=casinoBooks.usePeriod(data,clubId,userId,early?null:interval);
    const dated=early?prefetched:fallback;""")
    s=replace(s,'    const fresh = state?.scope === scope ? state : null;',"""    const fresh = state?.scope === scope ? state : null;
    // Each report attempt owns its requests. Never persist club data or carry totals across roles or periods.
    const scopeData=React.useMemo(()=>({role:user.role}),[scope,user.role]);
    const parallel=casinoBooks.usePeriod(scopeData,clubId,user.uid,summary?range:null);
    const prefetched=summary&&range?{...parallel,fromAt:range.fromAt,toAt:range.toAt}:null;""")
    s=replace(s,'React.createElement(PlayerSummary, {','React.createElement(PlayerSummary, {\n      prefetched,')
    s=replace(s,'if (summary || !document.hidden) load();','if(summary)setAttempt(n=>n+1);else if(!document.hidden)load();')
    s=replace(s,'"Loading your club report\\u2026"',"""prefetched?.owner?(prefetched.book?'Casino ready. Loading poker results…':prefetched.error?'Casino unavailable. Loading poker results…':'Loading poker and casino results…'):'Loading your club report…'""")
    return s.encode()
if __name__=='__main__':
    Path('web').write_bytes(web(Path('../fix23/web').read_bytes()))
    Path('report.js').write_bytes(report(Path('../fix23/p/assets/js/clubculation-names-47823.js').read_bytes()))
