"""Replace only the three Web report files in the exact published Pages archive."""
from pathlib import Path
import copy
import hashlib
import io
import sys
import tarfile

ROOT=Path(__file__).resolve().parents[2]
def patch_entry(html):
    replacements=[
        ("const openClubReports=useRef", "const [clubSummary,setClubSummary]=useState(false);\n  const openClubReports=useRef"),
        ("clubName:activeClub.name,call:pokerCommand,onBack:", "clubName:activeClub.name,call:pokerCommand,initialSummary:clubSummary,onBack:"),
        ("onClubculation: () => changeView('clubculation'),","onClubculation: (summary=false) => { setClubSummary(summary); changeView('clubculation'); },"),
        ("onClick:onClubculation},'CLUBCULATION'),", "onClick:()=>onClubculation(true)},'סיכום'),\n  canOpenBackoffice(user)&&onClubculation&&React.createElement('button',{type:'button',onClick:()=>onClubculation(false)},'CLUBCULATION'),"),
        ('assets/css/clubculation.css?v=423','assets/css/clubculation.css?v=summary-1'),
        ('assets/js/clubculation.js?v=423','assets/js/clubculation.js?v=summary-1')]
    for before,after in replacements:
        if html.count(before)!=1:raise ValueError('Unexpected report entry in released website')
        html=html.replace(before,after)
    return html

def build(source,target):
    with tarfile.open(source) as old:
        html=old.extractfile('./index.html').read()
        if hashlib.sha256(html).hexdigest()!='9940515f227db976ab9214ba0e4c8da1056739ddba70bb365b28e8ccdb49ba15':
            raise ValueError('Website changed since the summary was tested')
        changes={'./index.html':patch_entry(html.decode()).encode()}
        for file in ['assets/css/clubculation.css','assets/js/clubculation.js']:
            changes['./'+file]=(ROOT/file).read_bytes()
        with tarfile.open(target,'w') as new:
            for item in old:
                entry=copy.copy(item)
                if entry.name in changes:
                    data=changes.pop(entry.name);entry.pax_headers=dict(entry.pax_headers)
                    entry.size=len(data)
                    if 'size' in entry.pax_headers:entry.pax_headers['size']=str(entry.size)
                    new.addfile(entry,io.BytesIO(data))
                else:
                    new.addfile(entry,old.extractfile(item) if item.isfile() else None)
        if changes:raise ValueError('Missing report assets in current release')
if __name__=='__main__':
    build(*sys.argv[1:])
