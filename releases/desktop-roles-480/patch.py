from pathlib import Path
import hashlib
def sha(b):return hashlib.sha256(b).hexdigest()
def replace(s,a,b):
    if s.count(a)!=1:raise ValueError(a[:70])
    return s.replace(a,b)
def web(raw):
    if sha(raw)!='e64e4e576e14a3cf57672d00c884215f28a5718f590f9322c2ad5b804e34a82e':raise ValueError('Unexpected web shell')
    s=replace(raw.decode(),'name="app-version" content="479"','name="app-version" content="480"')
    s=replace(s,'app-update.js?v=479','app-update.js?v=480')
    return replace(s,'clubculation-479.js','clubculation-480.js').encode()
def report(raw):
    if sha(raw)!='586bee01093768322c0695693366b843acae88cecb9fb4bcfb8a3f33b7cc3654':raise ValueError('Unexpected report')
    return replace(raw.decode(),'const scopeData=React.useMemo(()=>({role:user.role}),[scope,user.role]);',"""// UI roles differ from the report role. Both server calls authorize independently.
    // PlayerSummary still requires a verified owner report for the same interval.
    const scopeData=React.useMemo(()=>({role:['club_owner','super_admin'].includes(user.role)?'owner':user.role}),[scope,user.role]);""").encode()
if __name__=='__main__':
    Path('web').write_bytes(web(Path('../desk479/web').read_bytes()))
    Path('report.js').write_bytes(report(Path('../desk479/report.js').read_bytes()))
