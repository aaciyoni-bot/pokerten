"""Run the real patched functions with controlled Firestore snapshots; no network or writes."""
import json
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent
for name in sys.argv[1:]:
    s = (Path(name) / 'index.html').read_text()
    def between(a, b):
        i = s.index(a)
        return s[i:s.index(b, i)]
    js = between('const pokerCommand=', '</script>')
    subprocess.run(['node', '--check'], input=js, text=True, check=True)
    parts = {
        'auth':between('const isGodUser = u => {','// A verified oversight'),
        'web':'confirmMemberUid' in s,
        'directory':between('  const directoryGod = isClubOversightUser(dbUser);','  useEffect(() => {}, [fbReady, dbUser?.uid]);'),
        'code':between('const clubCode = id => {','const ClubRotaryCarousel'),
        'search':between('  const lookupSequence = React.useRef(0);','  const [joinFor, setJoinFor]'),
        'enter':between('  const enterClub = async club => {','  const leaveToClubs'),
    }
    subprocess.run(['node', str(here / 'test_data.cjs')], input=json.dumps(parts), text=True, check=True)
    print('checked', name, flush=True)
