"""The offline fixture removes all production scripts. Restore just the feedback listener."""
from pathlib import Path
import re
from fast_tap import SNIPPET
root = Path('../site')
src = (root/'index.html').read_text()
page = root/'review.html'
fixture = page.read_text()
script = SNIPPET[SNIPPET.index('<script'):]
assert SNIPPET in src and 'id="pt-fast-tap-input"' not in fixture
assert fixture.count('id="pt-fast-tap"') == 1
page.write_text(fixture.replace('</head>', script+'</head>', 1))
for name in ('index', 'world483', 'table'):
    file = root/f'casino/{name}.html'
    if not file.exists():
        continue
    head = file.read_text().split('</head>',1)[0]
    assert SNIPPET in head
    head = re.sub(r'<script\b[^>]*>.*?</script>', '', head, flags=re.S|re.I)
    (file.parent/f'test-{name}.html').write_text(head + script +
        '</head><body><button type="button" id="action">Play</button></body></html>')
