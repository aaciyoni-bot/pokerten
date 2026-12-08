"""Apply a small, checked edit to the active settlement report source."""
import hashlib
from pathlib import Path
import io
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
MODULE = 'eligibleRake.js'

def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Unrecognized settlement source at: ' + old[:70])
    return source.replace(old, new)

def integration(report, store):
    lib = "require('./eligibleRake')"
    # Preserve the explicitly authorized transaction scope and all role projections.
    prefix, code = report.split('exports.pkSettlementReport=onCall', 1)
    handler, rest = code.split('exports.pkSettlementArchive=', 1)
    anchor = 'ctx=await S.context(tx,db,cid);'
    handler = once(handler, anchor, anchor + """
  const policy = await tx.get(ctx.ref.collection('state').doc('reportingPolicy'));
  const cashOnly = auth.role !== 'player' && policy.exists && policy.data().agentTournamentRake === 'exclude';
  auth.cashOnly = cashOnly;""")
    # The legacy report adapter also receives scoped logs for historical dates.
    fields = "const gameMoneyFields="
    start = prefix.index(fields)
    end = prefix.index(';', start)
    projected = prefix[start:end]
    if "'tableId'" not in projected:
        prefix = once(prefix, projected, projected.replace(']', ",'tableId']"))
    l, legacy = prefix.split('async function legacyData(', 1)
    legacy, tail = legacy.split('function legacyReport(', 1)
    legacy = once(legacy, 'games.docs.map(d=>d.data())', lib+'.games(games.docs.map(d=>d.data()),auth.cashOnly)')
    legacy = once(legacy, 'agentLogs?agentLogs.docs.map(d=>d.data()):[]', lib+'.commissions(agentLogs?agentLogs.docs.map(d=>d.data()):[],auth.cashOnly)')
    legacy = once(legacy, "agentQuery.select('agentUid','amount','at','accountingVersion','rakeSource')", "agentQuery.select('agentUid','amount','at','accountingVersion','rakeSource','tableId')")
    prefix = l + 'async function legacyData(' + legacy + 'function legacyReport(' + tail
    handler = once(handler,'sessions:[...sessions.docs.map(d=>d.data()),...live.sessions]', 'sessions:'+lib+'.games([...sessions.docs.map(d=>d.data()),...live.sessions],cashOnly)')
    handler = once(handler,'S.calculate(tx,db,cid,A.key(requested))', 'S.calculate(tx,db,cid,A.key(requested),cashOnly)')
    # A frozen legacy snapshot has no per-game source. Replace only the two
    # rake-dependent measures from matching dated logs, keeping archived net,
    # membership, balances, and period boundaries frozen.
    anchor = 'return{...legacyReport(auth,legacy.report,legacy),'
    handler = once(handler,anchor,'''let snapshot=legacy.report;
    if(cashOnly){
      const archivedPeriod={...legacy,historicalRange:true,legacy:true};
      const original=await tx.get(db.collection('gameLog').where('clubId','==',cid).select('uid','tableId','game','rake','rakeSource','at'));
      const cuts=await tx.get(humanCommissionQuery(db,cid).select('agentUid','amount','tableId','at','rakeSource','accountingVersion'));
      snapshot=require('./eligibleRake').archive(snapshot,original.docs.map(d=>d.data()),cuts.docs.map(d=>d.data()),archivedPeriod,Period.inPeriod);
    }
    return{...legacyReport(auth,snapshot,legacy),''')
    store = once(store,'async function calculate(tx,db,cid,cycleId){','async function calculate(tx,db,cid,cycleId,cashOnly=false){')
    store = once(store,'sessions:[...sessions.docs.map(s=>s.data()),...live.sessions]', 'sessions:'+lib+'.games([...sessions.docs.map(s=>s.data()),...live.sessions],cashOnly)')
    return prefix+'exports.pkSettlementReport=onCall'+handler+'exports.pkSettlementArchive='+rest, store

def activity_fields(report):
    lib = "require('./eligibleRake')"
    report = once(report,'return Legacy.withRecordedHands(full,',
        'return Legacy.withRecordedHands(auth.cashOnly ? '+lib+'.withEvents(full,games.docs.map(d=>d.data()),period,Period.inPeriod,now) : full,')
    return once(report,'legacyReport:Legacy.projectLegacy(full,auth)',
        'legacyReport:'+lib+'.retainEvents(full,auth,Legacy.projectLegacy(full,auth))')

def patched_archive(original, verify=False):
    with zipfile.ZipFile(io.BytesIO(original)) as archive:
        roots=[x for x in ('','./','functions/') if x+'pokerSettlement.js' in archive.namelist()]
        if len(roots)!=1: raise ValueError('Cannot identify active report source')
        root=roots[0]
        names=['pokerSettlement.js','settlementStore.js']
        sources=[archive.read(root+n).decode() for n in names]
        module=(HERE/MODULE).read_bytes()
        if root+MODULE in archive.namelist():
            previous = archive.read(root+MODULE)
            if "auth.cashOnly = cashOnly;" not in sources[0] or "require('./eligibleRake').games" not in sources[1]:
                raise ValueError('Policy integration changed')
            if previous == module and ".retainEvents(full,auth," in sources[0]:
                return None
            if hashlib.sha256(previous).hexdigest() != '7efc0c3f37d3a29929528de937fc478ff7f4357938b9f5868c831a80dd6d2f81':
                raise ValueError('Unrecognized policy revision')
            modified = dict(zip(names,sources))
        else:
            modified = dict(zip(names,integration(*sources)))
        if verify: raise ValueError('Updated report is not active')
        modified[names[0]] = activity_fields(modified[names[0]])
        with tempfile.TemporaryDirectory() as tmp:
            for name,source in modified.items():
                path=Path(tmp)/name
                path.write_text(source)
                subprocess.run(['node','--check',str(path)],check=True,capture_output=True)
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as new:
            for member in archive.infolist():
                name=member.filename.removeprefix(root)
                if name == MODULE: continue
                new.writestr(member,modified[name].encode() if name in modified else archive.read(member))
            new.writestr(root+MODULE,module,compress_type=zipfile.ZIP_DEFLATED)
        return out.getvalue()
