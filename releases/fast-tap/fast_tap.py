from pathlib import Path

import base64
import hashlib
HERE = Path(__file__).parent
SNIPPET = Path(__file__).with_name('fast-tap.html').read_text()
PAGES = ('index.html', 'casino/index.html', 'casino/world483.html', 'casino/table.html',
         'backoffice.html', 'he.html', 'update.html')

# Public edge email obfuscation changes the two informational documents in transit.
# Preserve the original files byte-for-byte. Neither page contains game controls.
INFO_493 = {
    'privacy.html': 'a3ba561b275d0bf0c6071871cc1e4e2a680e055d489f16d55157dc9660893d60',
    'delete-account.html': 'c3e585bede1be706865ac8e1b1498f6b83a5a5d6af5560372802fe04e0a8e8ce',
}

def lobby(content):
    src = content.decode()
    img = base64.b64encode(base64.b64decode((HERE/'table.webp.b64').read_bytes())).decode()
    css = (HERE/'resume.css').read_text().replace('__REFERENCE__', img)
    src = src.replace('</head>', '<style id="pt-return-seat">'+css+'</style>\n</head>', 1)
    anchor = 'function WorldPlay('
    assert src.count(anchor)==1
    src = src.replace(anchor, (HERE/'resume.js').read_text()+anchor, 1)
    old = "state.seat&&row(button('Return to '+state.seat.table,()=>send('table',{seatId:state.seat.id}),true))"
    assert src.count(old)==1
    src = src.replace(old,'state.seat&&worldSeatReturn(state,send,busy)')
    start = src.index("      const label = t.type === 'durak'", src.index('className: "lobby-return-tables'))
    end = src.index('    }));',start)
    assert src[start:end].count('leaveFromLobby(t)')==1 and 'onJoinPoker(t)' in src[start:end]
    return (src[:start]+(HERE/'club-card.js').read_text()+src[end:]).encode()

def patch(root):
    info = {n: (root/n).read_bytes() for n in INFO_493 if (root/n).is_file()}
    if (root/'mobile-updates/android-13/latest.json').exists():
        assert {n: hashlib.sha256(data).hexdigest() for n, data in info.items()} == INFO_493
    changed = set()
    for name in PAGES:
        file = root / name
        if not file.is_file():
            continue
        content = file.read_bytes()
        assert b'id="pt-fast-tap"' not in content and b'</head>' in content, name
        updated = content.replace(b'</head>', SNIPPET.encode() + b'</head>', 1)
        assert updated.replace(SNIPPET.encode(), b'', 1) == content
        file.write_bytes(lobby(updated) if name=='index.html' else updated)
        changed.add(name)
    assert 'index.html' in changed
    assert all((root/n).read_bytes() == data for n, data in info.items())
    print('Installed fast feedback in', root, sorted(changed))
    return changed

if __name__ == '__main__':
    import sys
    for arg in sys.argv[1:]:
        patch(Path(arg))
