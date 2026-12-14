"""Update the Casino dealer styling and only its cache key on Pages and Android.

python3 -B package.py BASE_TAR CLIENT_DIR OUTPUT_TAR > report.json

No scripts or images are sourced from the checkout. The web app stays at
463, the lobby and table JavaScript at 469. Only Android needs an OTA.
"""
import copy
import hashlib
import io
import json
import re
from pathlib import Path
import sys
import tarfile
import zipfile


BASE = "605c81043765de6e5587a07ab0508da883a154a35d2392dee455ae3a43f4db94"
CHANNEL = "mobile-updates/android-13/"
LATEST = CHANNEL + "latest.json"
ROOT = "https://pokerten.com/" + CHANNEL
OLD_ZIP = "525b2038800ea3cddf6487156c4ae3ee104791f60bf62fed7ec67fccffb2977b"
OLD_MANIFEST = "b350d3ad1616cdd0a032e10cac7583be18787ff4b56d71b3ed6d99664d90b754"
VERSION = "0.470.1"
UPDATER = "assets/js/native-update.js"
RELEASE = "assets/release.json"
TABLE = ("casino/table.html", "casino/table.js", "casino/shared.css")
LOBBY = ("casino/index.html", "casino/lobby.js", "casino/casino-lobby.css")
CLIENT = ("casino/table.html", "casino/shared.css")
IMAGES = ("casino/studio.webp", "casino/shoe.webp")
BACKGROUNDS = ("casino/arrival.webp", "casino/floor.webp")
GAMES = ("ultimate", "novo", "russian", "three", "caribbean", "holdem", "blackjack", "baccarat")
ART = tuple("casino/art/" + game + ".webp" for game in GAMES)
PUBLIC = (
    "index.html", RELEASE, "sw.js?v=463", "update.html",
    "assets/js/clubculation.js?v=463", "assets/js/poker-settlement-ui.js?v=463",
    "assets/sounds/zynga-23-29-705/catalog.json", "assets/sounds/zynga-23-29-705/bank-00.bin",
    "assets/sounds/zynga-23-29-705/bank-01.bin", "casino/index.html", "casino/lobby.js?v=469",
    "casino/casino-lobby.css?v=469", "casino/api.js", "casino/ui-values.js", "casino/style.css",
    "casino/table.html", "casino/shared.css?v=470", "casino/table.js?v=469", *IMAGES, *ART, *BACKGROUNDS,
)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def replace(data, old, new, count=1):
    check(data.count(old) == count, "Unexpected marker: " + repr(old))
    return data.replace(old, new)


def overlay(client, read):
    changes = {}
    check(client.is_dir() and not client.is_symlink(), "Bad client directory")
    for key in CLIENT:
        path = client / Path(key).name
        check(path.is_file() and not path.is_symlink(), "Missing or linked file: " + key)
        changes[key] = path.read_bytes()
    check(changes["casino/table.html"] == replace(read("casino/table.html"),
          b'shared.css?v=469"', b'shared.css?v=470"'), "Only the CSS cache key may change in table.html")
    html = changes["casino/table.html"].decode()
    css = changes["casino/shared.css"].decode()
    js = read("casino/table.js").decode()
    check('href="shared.css?v=470"' in html and 'src="table.js?v=469"' in html and
          'id="shared-app"' in html, "Missing table cache keys or mount point")
    check(css and all(Path(k).name in html + js + css for k in IMAGES), "Missing studio or shoe")
    check(all(t in js for t in ("pkCasinoBetaGame", "pkCasinoBetaGate", "currentUser", "clubId",
                                "encodeURIComponent", "sharedGames")), "Missing Casino routing or access checks")
    check_lobby(read)
    lobby_css = read("casino/casino-lobby.css").decode()
    for key in BACKGROUNDS:
        image = read(key)
        check(20 < len(image) < 8_000_000 and image[:4] == b"RIFF" and
              int.from_bytes(image[4:8], "little") + 8 == len(image) and
              image[8:12] == b"WEBP" and image[12:16] in (b"VP8 ", b"VP8X", b"VP8L"),
              "Missing or invalid WebP: " + key)
        pattern = r"""url\(\s*['"]?(?:\./)?""" + re.escape(Path(key).name) + r"""['"]?\s*\)"""
        check(re.search(pattern, lobby_css), "Missing lobby CSS background: " + key)
        check(bool(re.search(pattern, css)) == (key == "casino/floor.webp"),
              "Unexpected table CSS background: " + key)
    check(len({sha(read(k)) for k in BACKGROUNDS}) == len(BACKGROUNDS), "Duplicate backgrounds")
    return changes


def check_lobby(read, version="469"):
    lobby, script, sheet = (read(key).decode() for key in LOBBY)
    check(sheet.strip() and f'href="casino-lobby.css?v={version}"' in lobby and
          f'src="lobby.js?v={version}"' in lobby and 'id="casino-lobby"' in lobby and
          'id="casino-consent"' in lobby, "Missing lobby cache keys, mount point or consent")
    check(all(t in script for t in ("pkCasinoBetaGate", "currentUser", "clubId", "balanceMode",
                                    "isolated", "accepted", "table.html")), "Missing lobby routing or guards")


def native_links(path, data):
    if path not in ("casino/table.js", "casino/index.html", "casino/lobby.js"):
        return data
    check(b'href="../index.html"' not in data, 'Expected web links only in ' + path)
    count = data.count(b'href="../"')
    check(count == (1 if path == "casino/index.html" else 2), "Missing return links in " + path)
    return data.replace(b'href="../"', b'href="../index.html"')


def android(previous, web, read):
    # Patch the native bundle, NOT a copy of the website. Preserve local Firebase,
    # activation, updater lifecycle hooks, navigation, reports and all other files.
    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(previous)) as src:
        names = set(src.namelist())
        check(len(names) == len(src.namelist()) == 377 and names.issuperset(IMAGES + BACKGROUNDS), "Unexpected Android base")
        check(json.loads(src.read(RELEASE))["version"] == 469, "Wrong Android version")
        for path in (*TABLE, *LOBBY, *IMAGES, *ART, *BACKGROUNDS):
            expected = native_links(path, read(path))
            check(src.read(path) == expected, "Android and web base mismatch: " + path)
        index = replace(src.read("index.html"), b'app-version" content="469"', b'app-version" content="470"')
        index = replace(index, b'native-update.js?v=469"', b'native-update.js?v=470"')
        check(b"/casino/index.html?club=" in index and b"window.PokerAppUpdate?.ready()" in index and
              b"function watchAccountChanges(load)" in index and b"setInterval(load,30000)" not in index,
              "Unexpected Android shell")
        changes = {
            **{path: native_links(path, data) for path, data in web.items()},
            "index.html": index,
            RELEASE: replace(src.read(RELEASE), b'"version": 469', b'"version": 470'),
            UPDATER: replace(src.read(UPDATER), b"0.469.1", VERSION.encode()),
        }
        with zipfile.ZipFile(buf, "w") as dst:
            for info in src.infolist():
                name = info.filename
                dst.writestr(copy.copy(info), changes[name] if name in changes else src.read(info))
        check(buf.getbuffer().nbytes < 50_000_000, "Update exceeds Android limit")
        with zipfile.ZipFile(buf) as dst:
            check(set(dst.namelist()) == names and len(dst.namelist()) == 377 and
                  dst.testzip() is None, "Invalid Android archive")
            check({k for k in names if dst.read(k) != src.read(k)} == set(changes),
                  "Unexpected Android changes")
            for name, body in changes.items():
                check(dst.read(name) == body, "Bad Android member: " + name)
            tree = sha(b"".join(k.encode() + b"\0" + hashlib.sha256(dst.read(k)).digest()
                                for k in sorted(dst.namelist())))
    return buf.getvalue(), tree


def pack(base, client, output):
    check(not output.is_symlink() and (not output.exists() or not output.samefile(base)), "Unsafe output")
    with base.open("rb") as src:
        check(hashlib.file_digest(src, "sha256").hexdigest() == BASE, "Unrecognized production tar")
    with tarfile.open(base, "r:") as old:
        def read(key):
            return old.extractfile("./" + key).read()

        web = overlay(client, read)
        names = set(old.getnames())
        check(len(names) == len(old.getmembers()) and all(x.isdir() or x.isfile() for x in old),
              "Unexpected Pages structure")
        check(read("CNAME").strip() == b"pokerten.com" and json.loads(read(RELEASE))["version"] == 463,
              "Unexpected web version or host")
        check(all(read(k) != web[k] for k in CLIENT) and names.issuperset("./" + k for k in IMAGES + BACKGROUNDS),
              "Unexpected web delta")
        check(sha(read(LATEST)) == OLD_MANIFEST and not any(
              n.startswith("./" + CHANNEL + VERSION + "-") for n in names), "Stale Android manifest")
        manifest = json.loads(read(LATEST))
        slug = "0.469.1-" + OLD_ZIP[:16] + ".zip"
        previous = read(CHANNEL + slug)
        check(manifest == dict(version="0.469.1", runtime="android-13", minNativeBuild=13,
                               maxNativeBuild=15, checksum=OLD_ZIP, size=len(previous), url=ROOT + slug)
              and sha(previous) == OLD_ZIP, "Wrong previous Android OTA")
        data, tree = android(previous, web, read)
        digest = sha(data)
        slug = VERSION + "-" + digest[:16] + ".zip"
        manifest.update(version=VERSION, url=ROOT + slug, size=len(data), checksum=digest)
        delta = {"./" + k: v for k, v in web.items()}
        delta["./" + LATEST] = json.dumps(manifest, indent=2).encode() + b"\n"
        delta["./" + CHANNEL + slug] = data
        added = {"./" + CHANNEL + slug}
        check(len(delta) == 4 and delta.keys() - names == added, "Unexpected Pages additions")
        with tarfile.open(output, "w") as new:
            for item in old:
                if item.name not in delta:
                    new.addfile(copy.copy(item), old.extractfile(item) if item.isfile() else None)
                    continue
                entry = copy.deepcopy(item)
                entry.size, entry.pax_headers = len(delta[item.name]), {}
                new.addfile(entry, io.BytesIO(delta[item.name]))
            for name in sorted(delta.keys() - names):
                item = tarfile.TarInfo(name)
                item.size, item.mode, item.mtime = len(delta[name]), 0o644, old.getmember("./" + LATEST).mtime
                new.addfile(item, io.BytesIO(delta[name]))
        with tarfile.open(output, "r:") as new:
            check(set(new.getnames()) == names | added and len(new.getmembers()) == len(names) + 1,
                  "Unexpected Pages file list")
            for item in new:
                if item.isfile():
                    # Resolve against the old tar by name: changed files shift later offsets.
                    expected = delta[item.name] if item.name in delta else old.extractfile(item.name).read()
                    check(new.extractfile(item).read() == expected, "Unexpected Pages content: " + item.name)
            checks = {url: sha(new.extractfile("./" + url.split("?")[0]).read()) for url in PUBLIC}
            for k in (*IMAGES, *BACKGROUNDS, *ART):
                check(checks[k] == sha(read(k)), "Image hash changed in package: " + k)
            checks["casino/"] = checks["casino/index.html"]
            # Pin the reviewed public files and decoded OTA tree, independent of ZIP encoder.
            review = sha(json.dumps([checks, tree], sort_keys=True, separators=(",", ":")).encode())
            checks[LATEST] = sha(new.extractfile("./" + LATEST).read())
    print("Verified: only table CSS and its HTML cache key; JS, images, lobby, web 463 "
          "and prior OTAs unchanged. Android 0.470.1: 377 verified entries.", file=sys.stderr)
    return dict(review=review, checks=checks, androidTree=tree, manifest=manifest)


if __name__ == "__main__":
    print(json.dumps(pack(*map(Path, sys.argv[1:])), sort_keys=True, separators=(",", ":")))
