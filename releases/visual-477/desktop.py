"""Apply an isolated desktop navigation change to the deployed web shell."""
from pathlib import Path
import copy
import io
import subprocess
import sys
import tarfile
import hashlib
ROOT = Path(__file__).resolve().parent
BASE_INDEX = '7c72860f7c9f74d6b8b05eaf7a5245937b4ea04a6273c89276efdfd5c9c18323'

def digest(b):
    return hashlib.sha256(b).hexdigest()

def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Unexpected template: ' + old[:50])
    return source.replace(old, new)

def patch(body):
    if digest(body) != BASE_INDEX:
        raise ValueError('Unreviewed Pages shell')
    html = body.decode()
    style = (ROOT / 'toolbar.css').read_text()
    script = (ROOT / 'toolbar.js').read_text()
    html = once(html, '</head>', '<style id="pt-desktop-tools">\n' + style + '</style>\n</head>')
    html = once(html, 'function PokerTable({', script + '\nfunction PokerTable({')
    start = html.index('  desktopTable && !desktopTournament && React.createElement(')
    end = html.index('  tableInfoOpen && ReactDOM.createPortal(',start)
    if not 0 < end-start < 500:
        raise ValueError('Unexpected old heading')
    html = html[:start] + html[end:]
    # Keep the mobile footer, and its horizontal spacing on desktop, including Show / Check-Fold.
    chat = '}, React.createElement("button", {\n    onClick: () => ch.setChatOpen(!ch.chatOpen),\n    title: "Table chat",'
    html = once(html, chat, '}, desktopTable ? React.createElement("span", {className:"w-9 shrink-0", "aria-hidden":true}) : ' + chat[3:])
    badge = '}), !toolsOpen && (myPlayer?.sitOut ||'
    html = once(html, badge, "}), desktopTable && 'Menu', !toolsOpen && (myPlayer?.sitOut ||")
    portal = 'waitlist.length)), toolsOpen && ReactDOM.createPortal('
    html = once(html, portal, '''waitlist.length)),
    desktopTable && React.createElement(DesktopPokerTools, {
      variant:tableVariant, stakes:desktopTournament ? null : tableStakes, chat:ch
    }), toolsOpen && ReactDOM.createPortal(''')
    return html.encode()


def manifest(archive):
    """Compare the actual bytes served, including all mobile bundles and manifests."""
    files = {}
    for member in archive:
        name = str(Path(member.name))
        if name in files or name.startswith('/') or '..' in Path(name).parts:
            raise ValueError('Unexpected Pages path: ' + name)
        if member.isdir():
            files[name] = None
        elif member.isfile():
            h = hashlib.sha256()
            with archive.extractfile(member) as stream:
                for buf in iter(lambda: stream.read(1024 * 1024), b''):
                    h.update(buf)
            files[name] = h.hexdigest()
        else:
            raise ValueError('Unexpected Pages member: ' + name)
    return files


def build(source, output, expected):
    with tarfile.open(source, 'r:') as src:
        before = manifest(src)
        if before.get('index.html') != BASE_INDEX or not before.get('assets/brand/login-wordmark-v336.webp'):
            raise ValueError('Wrong Pages base or missing wordmark')
        with tarfile.open(output, 'x:') as dst:
            for item in src.getmembers():
                if item.isdir():
                    dst.addfile(item)
                    continue
                with src.extractfile(item) as stream:
                    if str(Path(item.name)) != 'index.html':
                        dst.addfile(item, stream)
                        continue
                    result = patch(stream.read())
                    app = result.split(b'<script>')[-1].split(b'</script>')[0]
                    if b'function DesktopPokerTools(' not in app:
                        raise ValueError('Web script not found')
                    subprocess.run(['node', '--check', '-'], input=app, check=True)
                    updated = copy.deepcopy(item)
                    updated.size = len(result)
                    updated.pax_headers.pop('size', None)
                    dst.addfile(updated, io.BytesIO(result))
    with tarfile.open(output, 'r:') as dst:
        after = manifest(dst)
    if before.keys() != after.keys() or [k for k in before if before[k] != after[k]] != ['index.html']:
        raise ValueError('Change outside the web shell or no-op')
    if after['index.html'] != digest(result):
        raise ValueError('Unexpected output body')
    print('Verified', len(after), 'entries. Only index.html changed:', after['index.html'])
    if expected != after['index.html']:
        raise ValueError('Web shell does not match tested build')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit('Usage: package.py SOURCE.tar OUTPUT.tar EXPECTED_INDEX_SHA256')
    build(*sys.argv[1:])
