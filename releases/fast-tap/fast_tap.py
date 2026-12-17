from pathlib import Path

SNIPPET = Path(__file__).with_name('fast-tap.html').read_text()
PAGES = ('index.html', 'casino/index.html', 'casino/world483.html', 'casino/table.html',
         'backoffice.html', 'he.html', 'update.html', 'privacy.html', 'delete-account.html')

def patch(root):
    changed = set()
    for name in PAGES:
        file = root / name
        if not file.is_file():
            continue
        content = file.read_bytes()
        assert b'id="pt-fast-tap"' not in content and b'</head>' in content, name
        updated = content.replace(b'</head>', SNIPPET.encode() + b'</head>', 1)
        assert updated.replace(SNIPPET.encode(), b'', 1) == content
        file.write_bytes(updated)
        changed.add(name)
    assert 'index.html' in changed
    print('Installed fast feedback in', root, sorted(changed))
    return changed

if __name__ == '__main__':
    import sys
    for arg in sys.argv[1:]:
        patch(Path(arg))
