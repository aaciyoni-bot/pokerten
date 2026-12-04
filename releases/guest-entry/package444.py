"""Patch the sign-in screens of the published 443 web and Android clients."""
import copy
import io
import json
import sys
import tarfile
import zipfile
from pathlib import Path

from client import once
from package443 import CHANNEL, sha

ROOT = Path(__file__).resolve().parent
AUTH = 'assets/js/poker-auth.js'
RELEASE = 'assets/release.json'
MANIFEST = CHANNEL + 'latest.json'
BASE_ANDROID = '80566f0081803b227315599162f7a399439f41122816d3de6744e02e3b58eb50'


def json_bytes(obj):
    return (json.dumps(obj, indent=2) + '\n').encode()


def auth_script(source):
    start = source.index('  function CodeLogin(')
    end = source.index('  function CodeSettings(', start)
    source = source[:start] + (ROOT / 'existing-account.js').read_text() + source[end:]
    source = once(source, ', [recover,setRecover]=useState(false)', '')
    source = once(source, 'recover?h(root.PokerAuthUI.CodeLogin,{loading}):', '')
    link = next(line for line in source.splitlines(True) if "href:'#recover-player'" in line)
    source = once(source, link, '')
    return once(source, 'onClick:recover?()=>setRecover(false):onBack', 'onClick:onBack')


def entry_page(source):
    start = source.index('function AuthView(')
    end = source.index('function LeadersView(', start)
    view = source[start:end]
    view = once(view, "[step, setStep] = useState('idle')",
                "[step, setStep] = useState(() => new URLSearchParams(window.location.search).get('account') === 'recovery' ? 'recovery' : 'idle')")
    # Keep the recovery screen linkable and preserve invite parameters on return.
    view = once(view, '  const googleLock = useRef(false);', """  const recovery = step === 'recovery';
  const accountLink = new URL(window.location.href);
  if (recovery) accountLink.searchParams.delete('account');
  else accountLink.searchParams.set('account', 'recovery');
  const googleLock = useRef(false);""")
    view = once(view, "'Your seat is waiting.'", "recovery ? 'Access your existing account' : 'Your seat is waiting.'")
    view = once(view, "'Sign in and join the game.'", "recovery ? 'Enter the player ID and personal code you already use.' : 'Sign in and join the game.'")
    view = once(view, "h(window.PokerAuthUI.GuestLogin,", """recovery ? h('div', {className:'login-code-panel'},
              h(window.PokerAuthUI.CodeLogin, {loading}),
              h('a', {href:accountLink.href, className:'login-back'}, 'Back')) :
            h(window.PokerAuthUI.GuestLogin,""")
    view = once(view, "h('footer', {className:'login-footer'},", """h('footer', {className:'login-footer'},
          step === 'idle' && h('a', {href:accountLink.href, className:'login-back'}, 'Help with an existing account'),""")
    return source[:start] + view + source[end:]


def common(read, native):
    html = read('index.html')
    auth = read(AUTH)
    expected_html = ('a130b153c0e70eabb6842fef8a7d36d13c557447529bb7770eb5f6a54ac86aa5'
                     if native else 'df03069684051c8d251292fc7e19ad5d44cca518bbe50d7618ec9aae0c41b0a3')
    if sha(html) != expected_html or sha(auth) != '686baa20a606936f6c71eebed6b45c16fe531e44be88edd14fc7ddf08bc76f6b':
        raise ValueError('Unrecognized sign-in source')
    html = entry_page(html.decode())
    for path in ('poker-auth', 'native-update' if native else 'app-update'):
        html = once(html, path + '.js?v=443', path + '.js?v=444')
    html = once(html, '<meta name="app-version" content="443">', '<meta name="app-version" content="444">')
    release = json.loads(read(RELEASE))
    if release['version'] != 443:
        raise ValueError('Expected client release 443')
    release['version'] = 444
    return {'index.html': html.encode(), AUTH: auth_script(auth.decode()).encode(), RELEASE: json_bytes(release)}


def bundle(base):
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(base)) as old, zipfile.ZipFile(out, 'w') as new:
        changes = common(old.read, native=True)
        updater = 'assets/js/native-update.js'
        changes[updater] = once(old.read(updater).decode(), '0.443.1', '0.444.1').encode()
        for info in old.infolist():
            data = changes.pop(info.filename) if info.filename in changes else old.read(info)
            new.writestr(copy.copy(info), data)
        if changes:
            raise ValueError('Missing Android update files')
    with zipfile.ZipFile(out) as new:
        if new.testzip():
            raise ValueError('Corrupt Android update')
    return out.getvalue()


def build(src, dest):
    with tarfile.open(src) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./' + path).read()

        changes = common(read, native=False)
        manifest = json.loads(read(MANIFEST))
        base = read(CHANNEL + manifest['url'].rsplit('/', 1)[1])
        if manifest['version'] != '0.443.1' or manifest['checksum'] != BASE_ANDROID or sha(base) != BASE_ANDROID:
            raise ValueError('Unexpected Android base')
        data = bundle(base)
        checksum = sha(data)
        path = CHANNEL + '0.444.1-' + checksum[:16] + '.zip'
        manifest.update(version='0.444.1', checksum=checksum, size=len(data), url='https://pokerten.com/' + path)
        changes[MANIFEST] = json_bytes(manifest)
        worker = once(read('sw.js').decode(), 'pokerten-shell-v443', 'pokerten-shell-v444')
        changes['sw.js'] = once(worker, "type:'POKERTEN_RELEASE',version:443", "type:'POKERTEN_RELEASE',version:444").encode()
        for member in old:
            name = member.name.removeprefix('./')
            if name in changes:
                payload = changes.pop(name)
                info = copy.deepcopy(member)
                info.size = len(payload)
                if 'size' in info.pax_headers:
                    info.pax_headers['size'] = str(info.size)
                new.addfile(info, io.BytesIO(payload))
            else:
                new.addfile(member, old.extractfile(member) if member.isfile() else None)
        if changes or './' + path in old.getnames():
            raise ValueError('Unexpected Pages archive layout')
        info = tarfile.TarInfo('./' + path)
        info.size = len(data)
        info.mtime = old.getmember('./index.html').mtime
        new.addfile(info, io.BytesIO(data))
    print('Built release 444 with Android checksum', checksum)


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
