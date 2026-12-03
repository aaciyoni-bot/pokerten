"""Apply the desktop presentation changes to the reviewed web artifact."""
import copy
import hashlib
import io
from pathlib import Path
import sys
import tarfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'table-layout'))
from package import once, release_html

BASE_SHA = 'b430d2a3e5fd61712dc1a0a5bcab936ed5fab05609ebd8f0cf26ff9317ef43b1'

def desktop_layout(html):
    html = once(html, '8:[0,1,2,4,6,7,8,9],9:[0,1,2,3,5,6,7,8,9]',
                '8:[0,1,2,3,5,7,8,9],9:[0,1,2,3,4,6,7,8,9]')
    html = once(html, 'function tournamentPotPosition(pot, board, field, occupied) {',
                'function tournamentPotPosition(pot, board, field, occupied, stayCentered = false) {')
    html = once(html, '  const anchors = [[midX, board.top - h - 7]',
        """  if (stayCentered) {
    for (const y of [board.top - h - 7, board.bottom + 7]) {
      if (fits(midX, y)) return {x:midX, y};
    }
    return; // The existing header slot stays visible when neither centered position fits.
  }
  const anchors = [[midX, board.top - h - 7]""")
    html = once(html, 'tournamentPotPosition(r, box(board), bounds, occupied);',
                "tournamentPotPosition(r, box(board), bounds, occupied, room.hasAttribute('data-desktop-client'));")
    # Tournament bets are fitted after cards; their provisional boxes cannot reserve a hand's seat.
    marker = "  const obstacles = Array.from(room.querySelectorAll('.poker-seat-plaque,.poker-hand-status,"
    html = once(html, marker, "  const betsPlacedAfterHands = room.matches('[data-desktop-client][data-tournament-table]');\n"+marker)
    marker = "    .map(el => ({...box(el).toJSON(), priority: el.matches('.poker-board,.poker-seat-plaque,.poker-action-dock')"
    html = once(html, marker, "    .filter(el => !betsPlacedAfterHands || !el.matches('.poker-bet'))\n"+marker)
    css = Path(__file__).with_name('layout.css').read_text()
    return once(html, '</head>', '<style id="desktop-symmetric-layout">'+css+'</style></head>')

def build_web(source, target):
    with source.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest() != BASE_SHA:
            raise ValueError('Published Pages artifact changed')
    with tarfile.open(source) as old, tarfile.open(target, 'w') as new:
        def read(path):
            return old.extractfile(path).read()
        worker = once(read('./sw.js').decode(), 'pokerten-shell-v441', 'pokerten-shell-v442')
        worker = once(worker, "type:'POKERTEN_RELEASE',version:441", "type:'POKERTEN_RELEASE',version:442")
        updates = {
            './index.html': release_html(read('./index.html'), False, 442, 441, 'app-update.js?v=441', desktop_layout),
            './assets/release.json': once(read('./assets/release.json').decode(), '"version": 441', '"version": 442').encode(),
            './sw.js': worker.encode()
        }
        for member in old.getmembers():
            entry = copy.copy(member)
            if member.name in updates:
                body = updates.pop(member.name)
                entry.size = len(body)
                entry.pax_headers = dict(entry.pax_headers)
                if 'size' in entry.pax_headers: entry.pax_headers['size'] = str(entry.size)
                new.addfile(entry, io.BytesIO(body))
            else:
                new.addfile(entry, old.extractfile(member) if member.isfile() else None)
        if updates:
            raise ValueError('Incomplete web artifact')

if __name__ == '__main__':
    build_web(Path(sys.argv[1]), Path(sys.argv[2]))
