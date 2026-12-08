"""Replace the report client and its cache key in the current Pages artifact."""
import copy
import hashlib
import io
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = {
    './index.html': '6ae162cf3796ba7269e2a1a3c70c277152e1a9b2ac921fa86a8c7ef91cf90131',
    './assets/js/clubculation.js': 'e110ba3f2479831376580a2d6d8e9632f7b38b9114002ea44b7012d3e3df66b1',
}

def package(source, dest):
    with tarfile.open(source) as old, tarfile.open(dest, 'w') as new:
        pending = set(BASE)
        for entry in old:
            member = copy.copy(entry)
            body = old.extractfile(entry) if entry.isfile() else None
            if entry.name in BASE:
                original = body.read()
                if hashlib.sha256(original).hexdigest() != BASE[entry.name]:
                    raise ValueError('Released report has changed')
                if entry.name.endswith('.html'):
                    old_src = b'assets/js/clubculation.js?v=summary-1'
                    if original.count(old_src) != 1:
                        raise ValueError('Report script reference changed')
                    data = original.replace(old_src, b'assets/js/clubculation.js?v=agency-2')
                else:
                    data = (ROOT / 'assets/js/clubculation.js').read_bytes()
                member.size = len(data)
                member.pax_headers = dict(entry.pax_headers)
                if 'size' in member.pax_headers:
                    member.pax_headers['size'] = str(member.size)
                body = io.BytesIO(data)
                pending.remove(entry.name)
            new.addfile(member, body)
        if pending:
            raise ValueError('Incomplete Pages archive')

if __name__ == '__main__':
    package(*sys.argv[1:])
