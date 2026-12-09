"""Install summary-only operations in the two existing report callables."""
import importlib.util
import io
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PRIOR = HERE.parent / 'tournament-entry-share'
sys.path.insert(0, str(PRIOR))
spec = importlib.util.spec_from_file_location('settlement_publisher', PRIOR / 'release.py')
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

MODULE = 'summaryRowEdits.js'
READ = """const baseView = await readView();
  const view = r.data?.entryBreakdown === true
    ? await require('./summaryRowEdits').read(tx,S.root(db,cid),auth,baseView,A.fail)
    : baseView;"""
WRITE = """ if(r.data?.action==='saveSummaryRow')return getFirestore().runTransaction(async tx=>{
  const db=getFirestore(),auth=await S.authority(tx,db,cid,r);
  return require('./summaryRowEdits').save(tx,S.root(db,cid),auth,r.data,A.fail,Date.now());
 });
"""

def transform(original, verify, anchor, updated):
    with zipfile.ZipFile(io.BytesIO(original)) as old:
        paths = [p for p in ('','./','functions/') if p+'pokerSettlement.js' in old.namelist()]
        if len(paths) != 1: raise ValueError('Unexpected report source archive')
        script, module = paths[0]+'pokerSettlement.js', paths[0]+MODULE
        src = old.read(script).decode()
        code = (HERE/MODULE).read_bytes()
        if updated in src and module in old.namelist() and old.read(module) == code: return None
        if verify or src.count(anchor) != 1 or module in old.namelist(): raise ValueError('Unexpected settlement revision')
        new_src = src.replace(anchor,updated).encode()
        for body in (new_src,code):
            subprocess.run(['node','--check'],input=body,check=True)
        out = io.BytesIO()
        with zipfile.ZipFile(out,'w') as new:
            for item in old.infolist():
                new.writestr(item,new_src if item.filename==script else old.read(item))
            new.writestr(module,code,compress_type=zipfile.ZIP_DEFLATED)
        return out.getvalue()

def report(original, verify=False):
    return transform(original,verify,'const view = await readView();',READ)

def terms(original, verify=False):
    anchor = " if(r.data?.action==='list')"
    return transform(original,verify,anchor,WRITE+anchor)

if __name__ == '__main__':
    publisher.build.patched_archive = report
    publisher.build.terms_archive = terms
    publisher.release(sys.argv[1])
