from pathlib import Path
import sys
base=Path(__file__).resolve().parent
def load(name):
    return (base/name).read_text(encoding='utf-8')
def patch(s):
    def replace(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b,1)
    anchor='<style id="pt-five-o">'
    a=s.index('</style>',s.index(anchor))
    s=s[:a]+load('table.css')+load('payout.css')+s[a:]
    lobby='function FiveLobby({scope,uid,blocked=false,paused=false,onWallet}){'
    replace(lobby,'\n'.join([load('session.js'),load('payout.js'),load('summary.js'),lobby]))
    current='   latest.current=next;update(next);tick(Date.now());'
    replace(current,'   next.session=fiveSession503(uid,scope,r);if(next.session?.stale)return;\n'+current)
    replace("  !data&&h('div',{className:'fo-offline'},","  !table&&data?.session?.ended&&data.session.played>0&&h(FiveSummary503,{s:data.session,lobby:true}),\n  !data&&h('div',{className:'fo-offline'},")
    replace('h(FiveTable,{t:table,act:send,busy,notice,back:close,now})','h(FiveTable,{t:table,act:send,busy,notice,back:close,now,session:data.session})')
    a=s.index('function FiveTable(')
    b=s.index('// Ephemeral, read-only admin views.',a)
    s=s[:a]+load('table.js').rstrip()+'\n\n'+s[b:]
    return s
if __name__=='__main__':
    path=Path(sys.argv[1])
    path.write_bytes(patch(path.read_bytes().decode('utf-8')).encode('utf-8'))
