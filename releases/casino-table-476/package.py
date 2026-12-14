"""Ship the 476 Casino lobby, entrance and eight table layouts on Pages/Android.

python3 -B package.py BASE_TAR CLIENT_DIR OUTPUT_TAR > report.json
python3 -B package.py BASE_TAR CLIENT_DIR --simulate DIR > report.json

Only the seven specified Casino client files are imported. The web shell remains 463.
"""
import argparse
import copy
import hashlib
import io
import json
import re
from pathlib import Path
import sys
import tarfile
import zipfile


BASE = "c323a181998689b83bff48cdabb39319d02f863551c59912d6ccb3afc5328f7f"
CHANNEL = "mobile-updates/android-13/"
LATEST = CHANNEL + "latest.json"
ROOT = "https://pokerten.com/" + CHANNEL
OLD_ZIP = "d0f209a9a06ab6835cd4a84c56e3af1a4871c2168d2bac587c051e732dddbcfe"
OLD_MANIFEST = "7db7689751d71921a62ee57fbbf250432f1e434691d2262b908894e9f48af8c1"
VERSION = "0.476.1"
UPDATER = "assets/js/native-update.js"
RELEASE = "assets/release.json"
TABLE = ("casino/table.html", "casino/table.js", "casino/shared.css")
LOBBY = ("casino/index.html", "casino/lobby.js", "casino/casino-lobby.css")
FELT = "casino/azure.webp"
IMAGES = ("casino/studio.webp", "casino/shoe.webp")
BACKGROUNDS = ("casino/arrival.webp", "casino/floor.webp")
GAMES = ("ultimate", "novo", "russian", "three", "caribbean", "holdem", "blackjack", "baccarat")
ART = tuple("casino/art/" + game + ".webp" for game in GAMES)
SPRITE = "casino/art/gallery-474.webp"
ENTRY = "casino/entrance-476.webp"
OVERLAY = TABLE + LOBBY + (ENTRY,)
PUBLIC = (
    ENTRY,
    SPRITE,
    "index.html", RELEASE, "sw.js?v=463", "update.html",
    "assets/js/clubculation.js?v=463", "assets/js/poker-settlement-ui.js?v=463",
    "assets/sounds/zynga-23-29-705/catalog.json", "assets/sounds/zynga-23-29-705/bank-00.bin",
    "assets/sounds/zynga-23-29-705/bank-01.bin", "casino/index.html", "casino/lobby.js?v=476",
    "casino/casino-lobby.css?v=476", "casino/api.js", "casino/ui-values.js", "casino/style.css",
    "casino/table.html", "casino/shared.css?v=476", "casino/table.js?v=476", FELT, *IMAGES, *ART, *BACKGROUNDS,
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
    for key in OVERLAY:
        path = client / Path(key).name
        check(path.is_file() and not path.is_symlink(), "Missing or linked file: " + key)
        changes[key] = path.read_bytes()
    expected = replace(read("casino/table.html"), b'shared.css?v=475"', b'shared.css?v=476"')
    expected = replace(expected, b'table.js?v=475"', b'table.js?v=476"')
    check(changes["casino/table.html"] == expected, "Only the cache keys may change in table.html")
    html, js, css = (changes[key].decode() for key in TABLE)
    check('href="shared.css?v=476"' in html and 'src="table.js?v=476"' in html and
          'id="shared-app"' in html, "Missing table cache keys or mount point")
    check(css and all(Path(k).name in html + js + css for k in IMAGES), "Missing studio or shoe")
    check(all(t in js for t in ("pkCasinoBetaGame", "pkCasinoBetaGate", "currentUser", "clubId",
                                "encodeURIComponent", "sharedGames")), "Missing Casino routing or access checks")
    check(all(fn in js for fn in ("receiptFor(", "sendStack(", "receiptRow(", "pendingDealer(")),
          "Missing settlement presentation")
    image = read(FELT)
    check(20 < len(image) < 8_000_000 and image[:4] == b"RIFF" and
          int.from_bytes(image[4:8], "little") + 8 == len(image) and
          image[8:12] == b"WEBP" and image[12:16] in (b"VP8 ", b"VP8X", b"VP8L"),
          "Missing or invalid table background")
    check("azure.webp" in css + js and all(t in css and t in js for t in ("az-felt", "az-bank")),
          "Missing table background, felt or chip bank")
    check(all(game in js for game in GAMES), "Missing Casino game")
    check(js != read(TABLE[1]).decode() and css != read(TABLE[2]).decode(), "Missing table changes")
    check_lobby(read)
    check_lobby(changes.__getitem__, "476")
    check(sha(changes[ENTRY]) == "750dde10d640b92e272054ed4a7691a6bce8411bc3fbadf83b2182470bc966de",
          "Unexpected entrance artwork")
    check(b'id="casino-arrival"' in changes[LOBBY[0]] and b'entrance-476.webp' in changes[LOBBY[0]]
          and b"finishArrival()" in changes[LOBBY[1]] and b".arrival-meter" in changes[LOBBY[2]],
          "Missing entrance")
    check(changes[LOBBY[1]].count(b"call('pkCasinoBetaGate'") == read(LOBBY[1]).count(b"call('pkCasinoBetaGate'"),
          "Gate call count changed")
    check(sha(read(SPRITE)) == "fc3978113d6326f817a8d242d95dcb27935e8e1a2c5033e30ab90e56d13d2647",
          "Existing lobby gallery must be preserved")
    check(all(x in js for x in ("return novoStation(d,locked,outline)", "return ultimateStation(d,locked,false,outline)",
                                "return twentyOneStation(p,d,locked)", "return twentyOneLive(h)")) and
          all(x in css for x in (".nv-station", ".ut-station", ".bj-arc", ".bj-live", ".pt-isle", ".draw-station", ".bc-station", ".az-viewing")),
          "Missing game-specific wagering layouts")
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


def check_lobby(read, version="474"):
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
        check(len(names) == len(src.namelist()) == 379 and names.issuperset(IMAGES + BACKGROUNDS + (FELT,)), "Unexpected Android base")
        check(json.loads(src.read(RELEASE))["version"] == 475, "Wrong Android version")
        for path in (*TABLE, *LOBBY, *IMAGES, *ART, *BACKGROUNDS, SPRITE, FELT):
            expected = native_links(path, read(path))
            check(src.read(path) == expected, "Android and web base mismatch: " + path)
        index = replace(src.read("index.html"), b'app-version" content="475"', b'app-version" content="476"')
        index = replace(index, b'native-update.js?v=475"', b'native-update.js?v=476"')
        check(b"/casino/index.html?club=" in index and b"window.PokerAppUpdate?.ready()" in index and
              b"function watchAccountChanges(load)" in index and b"setInterval(load,30000)" not in index,
              "Unexpected Android shell")
        changes = {
            **{path: native_links(path, data) for path, data in web.items()},
            "index.html": index,
            RELEASE: replace(src.read(RELEASE), b'"version": 475', b'"version": 476'),
            UPDATER: replace(src.read(UPDATER), b"0.475.1", VERSION.encode()),
        }
        with zipfile.ZipFile(buf, "w") as dst:
            for info in src.infolist():
                name = info.filename
                dst.writestr(copy.copy(info), changes[name] if name in changes else src.read(info))
            extra = zipfile.ZipInfo(ENTRY, date_time=src.getinfo("casino/arrival.webp").date_time)
            extra.compress_type = zipfile.ZIP_STORED
            extra.external_attr = 0o100644 << 16
            dst.writestr(extra, changes[ENTRY])
        check(buf.getbuffer().nbytes < 50_000_000, "Update exceeds Android limit")
        with zipfile.ZipFile(buf) as dst:
            check(set(dst.namelist()) == names | {ENTRY} and len(dst.namelist()) == 380 and
                  dst.testzip() is None, "Invalid Android archive")
            check({k for k in names if dst.read(k) != src.read(k)} == set(changes) - {ENTRY},
                  "Unexpected Android changes")
            for name, body in changes.items():
                check(dst.read(name) == body, "Bad Android member: " + name)
            tree = sha(b"".join(k.encode() + b"\0" + hashlib.sha256(dst.read(k)).digest()
                                for k in sorted(dst.namelist())))
    return buf.getvalue(), tree


def pack(base, client, output=None, simulate=None):
    check((output is None) != (simulate is None), "Specify either an output or --simulate")
    if output is not None:
        check(not output.is_symlink() and not output.exists(), "Output path already exists")
    else:
        check(simulate.is_dir() and not simulate.is_symlink() and not any(simulate.iterdir()),
              "Simulation requires an empty output directory")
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
        check(set(web) == set(OVERLAY) and all(read(k) != web[k] for k in TABLE + LOBBY) and
              names.issuperset("./" + k for k in IMAGES + BACKGROUNDS + (FELT,)),
              "Unexpected web delta")
        check(sha(read(LATEST)) == OLD_MANIFEST and not any(
              n.startswith("./" + CHANNEL + VERSION + "-") for n in names), "Stale Android manifest")
        manifest = json.loads(read(LATEST))
        slug = "0.475.1-" + OLD_ZIP[:16] + ".zip"
        previous = read(CHANNEL + slug)
        check(manifest == dict(version="0.475.1", runtime="android-13", minNativeBuild=13,
                               maxNativeBuild=15, checksum=OLD_ZIP, size=len(previous), url=ROOT + slug)
              and sha(previous) == OLD_ZIP, "Wrong previous Android OTA")
        data, tree = android(previous, web, read)
        digest = sha(data)
        slug = VERSION + "-" + digest[:16] + ".zip"
        manifest.update(version=VERSION, url=ROOT + slug, size=len(data), checksum=digest)
        delta = {"./" + k: v for k, v in web.items()}
        delta["./" + LATEST] = json.dumps(manifest, indent=2).encode() + b"\n"
        delta["./" + CHANNEL + slug] = data
        added = {"./" + CHANNEL + slug, "./" + ENTRY}
        check(len(delta) == 9 and delta.keys() - names == added, "Unexpected Pages additions")
        # Compute the same public hashes during a local rehearsal without duplicating the 735 MB tar.
        def expected_file(path):
            return delta["./" + path] if "./" + path in delta else read(path)

        checks = {url: sha(expected_file(url.split("?")[0])) for url in PUBLIC}
        if simulate is not None:
            (simulate / slug).write_bytes(data)
            (simulate / "latest.json").write_bytes(delta["./" + LATEST])
        else:
            with tarfile.open(output, "x") as new:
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
                check(set(new.getnames()) == names | added and len(new.getmembers()) == len(names) + len(added),
                      "Unexpected Pages file list")
                for item in new:
                    if item.isfile():
                        # Resolve against the old tar by name: changed files shift later offsets.
                        expected = delta[item.name] if item.name in delta else old.extractfile(item.name).read()
                        check(new.extractfile(item).read() == expected, "Unexpected Pages content: " + item.name)
                for url, digest0 in checks.items():
                    check(sha(new.extractfile("./" + url.split("?")[0]).read()) == digest0,
                          "Unexpected deployed hash for " + url)
        for k in (*IMAGES, *BACKGROUNDS, *ART, SPRITE, FELT):
            check(checks[k] == sha(read(k)), "Existing image changed in package: " + k)
        checks["casino/"] = checks["casino/index.html"]
        # Pin the reviewed public files and decoded OTA tree, independent of ZIP encoder.
        review = sha(json.dumps([checks, tree], sort_keys=True, separators=(",", ":")).encode())
        checks[LATEST] = sha(delta["./" + LATEST])
    print("Verified 476: Casino client only; web 463, existing artwork, reports and prior OTAs unchanged. "
          "Android 0.476.1: 380 verified entries.", file=sys.stderr)
    return dict(review=review, checks=checks, androidTree=tree, manifest=manifest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("client", type=Path)
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--simulate", type=Path, metavar="EMPTY_DIR", help="write only a local test update, not a tar")
    args = parser.parse_args()
    print(json.dumps(pack(**vars(args)), sort_keys=True, separators=(",", ":")))
