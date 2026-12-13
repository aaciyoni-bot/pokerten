"""Overlay five Casino table assets on the exact live Pages and Android bundles.

python3 -B package.py BASE_TAR CLIENT_DIR OUTPUT_TAR > report.json

No files from the checkout other than the five named assets enter the archive.
The web app stays at 463: navigation is network first, and table.html requests
fresh versions of the two changed dependencies. Only Android needs an OTA.
"""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile


BASE = "1f0434929987ceaa15c907ecbfa5b058ee347bdf6c1dea8ddc353f57703d584f"
CHANNEL = "mobile-updates/android-13/"
LATEST = CHANNEL + "latest.json"
ROOT = "https://pokerten.com/" + CHANNEL
OLD_ZIP = "0c1df05db551d08633bb09b534a220dcc04fbd0b5b46b50f6e53832b932f97f2"
OLD_MANIFEST = "5605e3b2bc6d2724d20715765c74ce009a08078ce2eb79a8f5c42432330b2c7f"
VERSION = "0.464.1"
UPDATER = "assets/js/native-update.js"
RELEASE = "assets/release.json"
TABLE = ("casino/table.html", "casino/table.js", "casino/shared.css")
IMAGES = ("casino/studio.webp", "casino/shoe.webp")
GAMES = ("ultimate", "novo", "russian", "three", "caribbean", "holdem", "blackjack", "baccarat")
ART = tuple("casino/art/" + game + ".webp" for game in GAMES)
PUBLIC = (
    "index.html", RELEASE, "sw.js?v=463", "update.html",
    "assets/js/clubculation.js?v=463", "assets/js/poker-settlement-ui.js?v=463",
    "assets/sounds/zynga-23-29-705/catalog.json", "assets/sounds/zynga-23-29-705/bank-00.bin",
    "assets/sounds/zynga-23-29-705/bank-01.bin", "casino/index.html", "casino/lobby.js?v=gallery1",
    "casino/casino-lobby.css?v=gallery1", "casino/api.js", "casino/ui-values.js", "casino/style.css",
    "casino/table.html", "casino/shared.css?v=464", "casino/table.js?v=464", *IMAGES, *ART,
)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def replace(data, old, new, count=1):
    check(data.count(old) == count, "Unexpected marker: " + repr(old))
    return data.replace(old, new)


def overlay(client):
    changes = {}
    check(client.is_dir() and not client.is_symlink(), "Bad client directory")
    for key in (*TABLE, *IMAGES):
        path = client / Path(key).name
        check(path.is_file() and not path.is_symlink(), "Missing or linked file: " + key)
        changes[key] = path.read_bytes()
    html, js, css = (changes[key].decode() for key in TABLE)
    check('href="shared.css?v=464"' in html and 'src="table.js?v=464"' in html and
          'id="shared-app"' in html, "Missing table cache keys or mount point")
    for key in IMAGES:
        image = changes[key]
        check(len(image) >= 30 and image[:4] == b"RIFF" and image[8:12] == b"WEBP" and
              int.from_bytes(image[4:8], "little") + 8 == len(image) and
              image[12:16] in (b"VP8 ", b"VP8L", b"VP8X"), "Invalid WebP: " + key)
        check(css and Path(key).name in html + js + css, "Unreferenced asset: " + key)
    shoe = changes["casino/shoe.webp"]
    # Check the alpha flag for both extended and simple lossless WebP containers.
    check((shoe[12:16] == b"VP8X" and shoe[20] & 0x10) or
          (shoe[12:16] == b"VP8L" and shoe[20] == 0x2f and shoe[24] & 0x10),
          "Blackjack shoe must support transparency")
    check(all(t in js for t in ("pkCasinoBetaGame", "pkCasinoBetaGate", "currentUser", "clubId",
                                "encodeURIComponent", "sharedGames")), "Missing Casino routing or access checks")
    return changes


def native_links(data):
    return replace(data, b'href="../"', b'href="../index.html"', 2)


def android(previous, web, read):
    # Patch the native bundle, NOT a copy of the website. Preserve local Firebase,
    # activation, updater lifecycle hooks, navigation, reports and all other files.
    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(previous)) as src:
        names = set(src.namelist())
        check(len(names) == len(src.namelist()) == 373 and names.isdisjoint(IMAGES), "Unexpected Android base")
        for path in (*TABLE, *ART, RELEASE):
            expected = native_links(read(path)) if path == "casino/table.js" else read(path)
            check(src.read(path) == expected, "Android and web base mismatch: " + path)
        index = replace(src.read("index.html"), b'app-version" content="463"', b'app-version" content="464"')
        index = replace(index, b'native-update.js?v=463"', b'native-update.js?v=464"')
        check(b"/casino/index.html?club=" in index and b"window.PokerAppUpdate?.ready()" in index and
              b"function watchAccountChanges(load)" in index and b"setInterval(load,30000)" not in index,
              "Unexpected Android shell")
        changes = {
            **web,
            "casino/table.js": native_links(web["casino/table.js"]),
            "index.html": index,
            RELEASE: replace(src.read(RELEASE), b'"version": 463', b'"version": 464'),
            UPDATER: replace(src.read(UPDATER), b"0.463.1", VERSION.encode()),
        }
        with zipfile.ZipFile(buf, "w") as dst:
            for info in src.infolist():
                name = info.filename
                dst.writestr(copy.copy(info), changes[name] if name in changes else src.read(info))
            for key in IMAGES:
                image = zipfile.ZipInfo(key)
                image.create_system, image.external_attr = 3, 0o100644 << 16
                dst.writestr(image, changes[key])
        check(buf.getbuffer().nbytes < 50_000_000, "Update exceeds Android limit")
        with zipfile.ZipFile(buf) as dst:
            check(set(dst.namelist()) == names | set(IMAGES) and len(dst.namelist()) == 375 and
                  dst.testzip() is None, "Invalid Android archive")
            check({k for k in names if dst.read(k) != src.read(k)} == changes.keys() - set(IMAGES),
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
    web = overlay(client)
    with tarfile.open(base, "r:") as old:
        def read(key):
            return old.extractfile("./" + key).read()

        names = set(old.getnames())
        check(len(names) == len(old.getmembers()) and all(x.isdir() or x.isfile() for x in old),
              "Unexpected Pages structure")
        check(read("CNAME").strip() == b"pokerten.com" and json.loads(read(RELEASE))["version"] == 463,
              "Unexpected web version or host")
        check(all(read(k) != web[k] for k in TABLE) and names.isdisjoint("./" + k for k in IMAGES),
              "Unexpected web delta")
        check(sha(read(LATEST)) == OLD_MANIFEST and not any(
              n.startswith("./" + CHANNEL + VERSION + "-") for n in names), "Stale Android manifest")
        manifest = json.loads(read(LATEST))
        slug = "0.463.1-" + OLD_ZIP[:16] + ".zip"
        previous = read(CHANNEL + slug)
        check(manifest == dict(version="0.463.1", runtime="android-13", minNativeBuild=13,
                               maxNativeBuild=15, checksum=OLD_ZIP, size=len(previous), url=ROOT + slug)
              and sha(previous) == OLD_ZIP, "Wrong previous Android OTA")
        data, tree = android(previous, web, read)
        digest = sha(data)
        slug = VERSION + "-" + digest[:16] + ".zip"
        manifest.update(version=VERSION, url=ROOT + slug, size=len(data), checksum=digest)
        delta = {"./" + k: v for k, v in web.items()}
        delta["./" + LATEST] = json.dumps(manifest, indent=2).encode() + b"\n"
        delta["./" + CHANNEL + slug] = data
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
            check(set(new.getnames()) == names | delta.keys() and len(new.getmembers()) == len(names) + 3,
                  "Unexpected Pages file list")
            for item in new:
                if item.isfile():
                    # Resolve against the old tar by name: changed files shift later offsets.
                    expected = delta[item.name] if item.name in delta else old.extractfile(item.name).read()
                    check(new.extractfile(item).read() == expected, "Unexpected Pages content: " + item.name)
            checks = {url: sha(new.extractfile("./" + url.split("?")[0]).read()) for url in PUBLIC}
            checks["casino/"] = checks["casino/index.html"]
            # Pin the reviewed public files and decoded OTA tree, independent of ZIP encoder.
            review = sha(json.dumps([checks, tree], sort_keys=True, separators=(",", ":")).encode())
            checks[LATEST] = sha(new.extractfile("./" + LATEST).read())
    print("Verified: 3 table replacements + studio and shoe; web 463, gallery, reports and previous OTAs "
          "unchanged. Android 0.464.1: 375 verified entries.", file=sys.stderr)
    return dict(review=review, checks=checks, androidTree=tree, manifest=manifest)


if __name__ == "__main__":
    print(json.dumps(pack(*map(Path, sys.argv[1:])), sort_keys=True, separators=(",", ":")))
