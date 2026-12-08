"""Extend the authenticated, read-only settlement response in the active revision."""
import io
import os
import subprocess
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODULE = 'tournamentEntryShare.js'
MARK = "require('./tournamentEntryShare').append"

def install(source):
    before, rest = source.split('exports.pkSettlementReport=onCall', 1)
    handler, after = rest.split('exports.pkSettlementArchive=', 1)
    start = 'auth.cashOnly = cashOnly;'
    end = ' },{readOnly:true});'
    if handler.count(start) != 1 or handler.count(end) != 1:
        raise ValueError('Unexpected read-only report revision')
    handler = handler.replace(start, start+'\n  const readView = async () => {')
    handler = handler.replace(end, """
  };
  const view = await readView();
  if (r.data?.entryBreakdown !== true || !policy.exists) return view;
  if (auth.owner && cashOnly && !policy.data().tournamentEntryShare) return {...view,canConfigureTournamentEntryShare:true};
  return require('./tournamentEntryShare').append(tx,db,cid,auth,view,policy.data().tournamentEntryShare);
"""+end)
    return before+'exports.pkSettlementReport=onCall'+handler+'exports.pkSettlementArchive='+after

def patched_archive(original, verify=False):
    with zipfile.ZipFile(io.BytesIO(original)) as old:
        paths=[p for p in ('','./','functions/') if p+'pokerSettlement.js' in old.namelist()]
        if len(paths)!=1: raise ValueError('Report source not found')
        prefix=paths[0]
        report=prefix+'pokerSettlement.js'
        module=prefix+MODULE
        src=old.read(report).decode()
        code=(HERE/MODULE).read_bytes()
        if MARK in src or module in old.namelist():
            if MARK not in src or old.read(module)!=code: raise ValueError('Unexpected installed revision')
            return None
        if verify: raise ValueError('Release is not active')
        updated=install(src).encode()
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root/'report.js').write_bytes(updated)
            (root/MODULE).write_bytes(code)
            (root/'settlementPeriod.js').write_bytes(old.read(prefix+'settlementPeriod.js'))
            subprocess.run(['node','--check',str(root/'report.js')],check=True)
            subprocess.run(['node','--test',str(HERE/'entries.test.cjs')],env=dict(os.environ,ENTRY_MODULE=str(root/MODULE)),check=True)
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as new:
            for item in old.infolist():
                new.writestr(item,updated if item.filename==report else old.read(item))
            new.writestr(module,code,compress_type=zipfile.ZIP_DEFLATED)
        return out.getvalue()

def terms_archive(original, verify=False):
    with zipfile.ZipFile(io.BytesIO(original)) as old:
        paths=[k for k in ('pokerSettlement.js','functions/pokerSettlement.js','./pokerSettlement.js') if k in old.namelist()]
        if len(paths)!=1: raise ValueError('Unknown agreement archive')
        path=paths[0]
        src=old.read(path).decode()
        branch=(HERE/'configure.js').read_text()
        if branch in src: return None
        if verify: raise ValueError('Terms update is not active')
        prior,handler=src.split('exports.pkSettlementTerms=onCall',1)
        anchor=" if(r.data?.action==='list')"
        if handler.count(anchor)!=1: raise ValueError('Unknown terms handler')
        src=prior+'exports.pkSettlementTerms=onCall'+handler.replace(anchor,branch+anchor)
        with tempfile.TemporaryDirectory() as directory:
            file=Path(directory)/'terms.js'
            file.write_text(src)
            subprocess.run(['node','--check',str(file)],check=True)
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as new:
            for item in old.infolist():
                new.writestr(item,src.encode() if item.filename==path else old.read(item))
        return out.getvalue()
