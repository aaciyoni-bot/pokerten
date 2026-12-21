"""Add Hebrew Rummy game names to the existing 518 embedded client."""
from hashlib import sha256
from pathlib import Path
import subprocess

OLD = 'assets/rummy518-afd8762287a12d4e.txt'
BASE = 'afd8762287a12d4e414ef021dd36e761a520edb12ae4afc3ab0f489c0899fb28'


def patch_rummy(root: Path) -> str:
    raw = (root / OLD).read_bytes()
    assert sha256(raw).hexdigest() == BASE
    html = raw.decode('utf-8')

    def replace(before, after, count=1):
        nonlocal html
        assert html.count(before) == count, before
        html = html.replace(before, after)

    replace('const rl518=(()=>{', """const hebrew519=document.documentElement.lang==='he';
if(hebrew519)document.title='POKERTEN · רמי';
const rl518=(()=>{""")
    replace("rl518('Closed')+' · '+f(c.buyIn):rl518('Open')+' · '+f(c.stakes)",
            "rl518(hebrew519?'Closed Rummy':'Closed')+' · '+f(c.buyIn):rl518(hebrew519?'Open Rummy':'Open')+' · '+f(c.stakes)")
    replace("false,(own?rl518('Return to table'):rl518('Table details'))",
            "false,(hebrew519?ppName(c.mode)+' · ':'')+(own?rl518('Return to table'):rl518('Table details'))")
    replace('<b>RUMMY</b>', "<b>${hebrew519?'רמי':'RUMMY'}</b>", 3)
    # Read the title in Hebrew order, while preserving the two-line lock/wordmark.
    replace('<h2 id="pp-title"><span>${ico(c.mode,16)}${rl518(mode)}</span> Rummy</h2>',
            """<h2 id="pp-title">${hebrew519?'רמי ':''}<span>${ico(c.mode,16)}${rl518(mode)}</span>${hebrew519?'':' Rummy'}</h2>""")
    replace('</style>', """
html:lang(he) .rrText strong{direction:rtl;unicode-bidi:isolate;white-space:normal;line-height:1.2;letter-spacing:normal}
html:lang(he) .rStatus{flex-shrink:0;margin-left:4px}
html:lang(he) .pp-photo h2{display:flex;flex-direction:column-reverse;align-items:flex-start}
html:lang(he) .pp-photo h2,html:lang(he) .pp-photo h2 span,html:lang(he) .waitArt b,html:lang(he) .sideArt b{letter-spacing:normal}
</style>""")
    assert html.count('<script>') == html.count('</script>') == 1
    assert "world?rl518('Computer-controlled players" in html
    assert "const showStaff=()=>user?.canSeeAutomation===true;" in html
    assert "connect-src 'none'" in html and 'const offline=false;' in html
    subprocess.run(['node','--check','-'], input=html.split('<script>')[1].split('</script>')[0].encode(), check=True)
    data = html.encode('utf-8')
    name = 'assets/rummy519-' + sha256(data).hexdigest()[:16] + '.txt'
    target = root / name
    if target.exists():
        assert target.read_bytes() == data
    else:
        target.write_bytes(data)
    assert (root / OLD).read_bytes() == raw
    return name
