from pathlib import Path
import hashlib
art={}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,'Unexpected source '+a[:55])
    return s.replace(a,b)
def report(raw):
    require(hashlib.sha256(raw).hexdigest()=='a07bcacaff8c8e03c613bce2d2e46f9212a0f91fbd9d0763f2ba1809b93858c7','Check source')
    s=raw.decode()
    def edit(a,b):
        nonlocal s
        s=replace(s,a,b)
    edit('  function controls(c){',Path(__file__).with_name('period.js').read_text()+"""
  function controls(c){
    if(c.owner&&c.period)return h('div',{className:'cc-casino-tools',style:{marginBlock:12,color:'#c6d6df'}},
     c.error&&h('button',{type:'button',onClick:c.load},'Retry Casino'),
     h('span',{role:'status'},c.error?' Casino unavailable for this period · Poker only':c.busy?'Loading Casino for this period…':'Casino · Selected period · Included in combined totals'));
""")
    edit('return {use,controls','return {use,usePeriod,controls')
    edit('const casino=casinoBooks.use(data,clubId,userId);\n    const selected',"""const interval=data.dateRange||null;
    const dated=casinoBooks.usePeriod(data,clubId,userId,interval);
    const legacyBook=casinoBooks.use(data,clubId,userId);
    const casino=interval?dated:legacyBook;
    const selected""")
    edit('    const direction = amount =>',"""    const matched=!!(casino.period&&casino.owner&&casino.book?.complete);
    const ignored=new Set(excluded.map(p=>p.id));
    const shown=new Set(rows.map(r=>r.id));
    let casinoNet=0;
    if(matched)for(const [uid,p] of casino.book.rows)if(shown.has(uid)||(!selected&&!ignored.has(uid)))casinoNet=addCents(casinoNet,p.netCents);
    const combined=(value,id)=>matched?addCents(value,casino.book.rows.get(id)?.netCents??0):value;
    const combinedNet=matched?addCents(net,casinoNet):net;
    const combinedTotal=addCents(combinedNet,rake);
    const direction = amount =>""")
    edit("casinoBooks.extra(casino,rows,split,selected)","casinoBooks.extra(casino,matched?rows.concat(excluded):rows,split,selected)")
    edit("row(c,p.uid,true),h('td',null,'—'),h('td',null,'—')","row(c,p.uid,true),h('td',null,c.period?fmt(p.netCents):'—'),h('td',null,'—')")
    edit('React.createElement("small",null,"All time")','React.createElement("small",null,casino.period?"Period":"All time")')
    edit('}, "Total result"), /*#__PURE__*/React.createElement("th",','}, matched?"Combined result":"Poker result"), /*#__PURE__*/React.createElement("th",')
    edit("const due = Object.hasOwn(row, 'closing') ? row.closing : row.result;","const due = combined(Object.hasOwn(row,'closing')?row.closing:row.result,row.id);")
    edit("}, summaryMoney(row.result)), row.discount","}, summaryMoney(combined(row.result,row.id))), row.discount")
    edit("due !== row.result","due !== combined(row.result,row.id)")
    edit('!selected&&casino.book?.complete?casinoBooks.fmt(casino.book.net):"—"), money(net), money(rake)','matched?summaryMoney(casinoNet):!selected&&casino.book?.complete?casinoBooks.fmt(casino.book.net):"—"), money(combinedNet), money(rake)')
    edit('"strong", null, "Total result + total rake"','"strong", null, matched?"Poker + Casino + poker rake":"Poker result + poker rake"')
    edit('summaryMoney(net), " + ", summaryMoney(rake)','summaryMoney(net), matched?" + "+summaryMoney(casinoNet):"", " + ", summaryMoney(rake)')
    edit('summaryMoney(total))), info?.canEdit','summaryMoney(combinedTotal))), info?.canEdit')
    edit('ready:hasActivity&&total!==null','ready:hasActivity&&combinedTotal!==null')
    edit('casino.owner&&!casino.book?.complete?\'Poker only','casino.error?\'Poker only · Casino unavailable\':casino.owner&&!casino.book?.complete?\'Poker only')
    edit("agent,!!casino.book?.complete);","agent,casino.book?.complete?(casino.period?'period':'all'):null);")
    edit("text('Total result + total rake',44","text(casino==='period'?'Poker + Casino + poker rake':'Poker result + poker rake',44")
    edit("(casino?'Casino figures","(casino==='period'?'Casino and poker cover the same dates. Combined result excludes poker rake.':casino?'Casino figures")
    edit("period:summaryDates(start,end),casino,ready:","period:summaryDates(start,end),casino:{...casino,filtered:!!selected},ready:")
    edit("'Includes the selected period and agent.'","casino.filtered&&casino.period?'Casino includes only players in this filtered poker report.':'Includes the selected period and agent.'")
    edit("agent,casino.book?.complete?(casino.period?'period':'all'):null);","agent,casino.book?.complete?(casino.period?'period':'all'):null,casino.filtered);")
    edit("function ccSummaryFile(paper,club,agent,casino){","function ccSummaryFile(paper,club,agent,casino,filtered){")
    edit("'Casino and poker cover the same dates. Combined result excludes poker rake.'","(filtered?'Casino covers the same dates for players in this filtered poker report.':'Casino and poker cover the same dates. Combined result excludes poker rake.')")
    return s.encode()
def patch(raw,native=False):
    return replace(raw.decode(),'src="assets/js/clubculation-pdf-47821.js"','src="assets/js/clubculation-period-47822.js"').encode()
if __name__=='__main__':
    import package
    package.zip_patch(Path('../settlement/live.zip').read_bytes(),'p')
    Path('web').write_bytes(patch(Path('../settlement/web').read_bytes()))
