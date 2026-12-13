"""Add the optional owner-only club chip ledger to the pinned v462 report bundles."""
from pathlib import Path
import hashlib,sys,subprocess
root=Path(sys.argv[1])
here=Path(__file__).resolve().parent
hook=(here/'accounting-hook.js').read_text()
def one(s,x,y):
    if s.count(x)!=1:raise RuntimeError('Unexpected report anchor '+repr(x[:80])+' count '+str(s.count(x)))
    return s.replace(x,y)
def source(file,digest):
    path=root/'assets/js'/file
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:raise ValueError('Not the verified v462 '+file)
    return path.read_text()
office='clubculation.js'
account='poker-settlement-ui.js'
c=source(office,'6770fea7581f6b9784aa9be1f3f3aa50579e68407940256859b057a411dc55b4')
s=source(account,'fd3bdfe135e2b7bb9a5d25c80905669aa369cc703f61f7c63534a557a43e064a')
# Add to the existing module closures only. No global hooks or persistent records.
c=one(c,'  function officeSheets(data, options) {',hook+'\n  function officeSheets(data, options) {')
c=one(c,'const report = global.ClubculationWorkbook.buildReport(data, options);','const report = casinoBooks.enrich(global.ClubculationWorkbook.buildReport(data, options),options.casino);')
c=one(c,"    const selected = data.role === 'agent' ? userId : agent;", """    const casino=casinoBooks.use(data,clubId,userId);
    const selected = data.role === 'agent' ? userId : agent;""")
c=one(c,'const hasActivity = rows.length > 0','const hasActivity = (!selected && !!casino.book?.rows.size) || rows.length > 0')
c=one(c,'}, data.canConfigureTournamentEntryShare &&','}, casinoBooks.controls(casino), data.canConfigureTournamentEntryShare &&')
c=one(c,'split.percent, "%)"))),','split.percent, "%)"))), casino.owner && React.createElement("th",{scope:"col"},"CASINO", React.createElement("small",null,"All time")),')
c=one(c,"money(row.tournamentRake, rateNote(row, 'tournamentBps'))),","money(row.tournamentRake, rateNote(row, 'tournamentBps'))), casinoBooks.row(casino, row.id, true),")
c=one(c,'})), hasActivity && /*#__PURE__*/React.createElement("tfoot"', '}),casinoBooks.extra(casino,rows,split,selected)), hasActivity && /*#__PURE__*/React.createElement("tfoot"')
c=one(c,'}, "Total"), money(net), money(rake)','}, "Total"), casino.owner && React.createElement("td",null,!selected&&casino.book?.complete?casinoBooks.fmt(casino.book.net):"—"), money(net), money(rake)')
c=one(c,'const report = useMemo(() => officeSheets(data, {','const casino=casinoBooks.use(data,clubId,userId);\n    const report = useMemo(() => officeSheets(data, {casino,')
c=one(c,'}), [data, clubId, clubName, userId]);','}), [data, clubId, clubName, userId, casino.owner, casino.book]);')
c=one(c,'const excel = officeSheets(data, {','const excel = officeSheets(data, {casino,')
c=one(c,'"aria-label": "Clubculation report"\n    },','"aria-label": "Clubculation report"\n    }, casinoBooks.controls(casino),')
for name in ('excel','print'):
    event="onClick: () => output('"+name+"')"
    c=one(c,event,'disabled: !!casino.busy || !!casino.book?.cursor, '+event)
c=one(c,'key: c.key,\n      scope: "col"','key: c.key,\n      style:c.key==="casinoNet"?{whiteSpace:"normal",minWidth:84}:c.key==="casinoGames"?{whiteSpace:"normal",minWidth:144}:undefined,\n      scope: "col"')
# Profile cards and export use the same on-demand authenticated dataset.
s=one(s,'  function People({',hook+'\n  function People({\n    casino,')
s=one(s,'  function LegacyCurrent({','  function LegacyCurrent({\n    casino,')
s=one(s,'    const actionRef = useRef(false),','    const casino=casinoBooks.use(data,clubId,user.uid);\n    const actionRef = useRef(false),')
s=one(s,'React.createElement(People, {','React.createElement(People, {casino,')
s=one(s,'React.createElement(LegacyCurrent, {','React.createElement(LegacyCurrent, {casino,')
s=one(s,'sync, errorBox, data.cycleClose','sync, errorBox, ["report","players","history"].includes(tab) && casinoBooks.controls(casino), data.cycleClose')
for key in ('key','p.uid'):
    token='expanded === '+key+' && /*#__PURE__*/React.createElement("div", {\n        className: "st-account-detail"\n      },' if key=='key' else 'expanded === p.uid && /*#__PURE__*/React.createElement("div", {\n      className: "st-account-detail"\n    },'
    s=one(s,token,token+' casinoBooks.row(casino,'+('p.playerId' if key=='key' else 'p.uid')+',false),')
s=one(s,'disabled: busy || !!error || data.needsPeriodStart,','disabled: busy || !!error || data.needsPeriodStart || !!casino.busy || !!casino.book?.cursor,')
s=one(s,"global.PokerSettlementExcel.download(data, {","""if(casino.book?.complete && global.ClubculationWorkbook){
            const model=global.ClubculationWorkbook.buildReport(data,{clubId,userId:user.uid,omitZeroResults:true});
            global.ClubculationWorkbook.downloadReport(casinoBooks.fullWorkbook(model,casino));
          }else global.PokerSettlementExcel.download(data, {""")
html=(root/'index.html').read_text()
for name,js in [(office,c),(account,s)]:
    subprocess.run(['node','--check'],input=js,text=True,check=True)
    html=one(html,'assets/js/'+name+'?v=462"','assets/js/'+name+'?v=463"')
for name,js in [(office,c),(account,s)]:
    (root/'assets/js'/name).write_text(js)
(root/'index.html').write_text(html)
print('Verified separate Casino columns in Summary, detailed player reports, player accounts, print and Excel.')
