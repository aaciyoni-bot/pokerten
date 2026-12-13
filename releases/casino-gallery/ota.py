"""Android 0.463.1 overlay for the reviewed web 463 + Casino gallery Pages artifact.

python3 -B ota.py GALLERY.tar OUTPUT.tar
Stdout is the new Android manifest. The caller must verify the source Pages
artifact and reviewed gallery overlay before invoking this step.
"""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile

CHANNEL = "./mobile-updates/android-13/"
ROOT = "https://pokerten.com/" + CHANNEL[2:]
OLD = "7d150821c1355a2d9cb3de20ae277ec555b052ce850ac6b76759761f5e14174f"
VERSION = "0.463.1"
UPDATER = "assets/js/native-update.js"
REPORTS = ("assets/js/clubculation.js", "assets/js/poker-settlement-ui.js")
GAMES = ("ultimate", "novo", "russian", "three", "caribbean", "holdem", "blackjack", "baccarat")
ART = {"casino/art/" + game + ".webp" for game in GAMES}
GALLERY = {"casino/index.html", "casino/lobby.js", "casino/casino-lobby.css"} | ART
WEB = {
    "index.html": "7c72860f7c9f74d6b8b05eaf7a5245937b4ea04a6273c89276efdfd5c9c18323",
    "assets/release.json": "ee87e3c724ba0586179a76f771997bc479a88d1da55724fc862d309bbe18a8ff",
    REPORTS[0]: "723d50884b7f82b961f2c01be8f81c818a59a78554d3a4ccbb981f875a64cfc1",
    REPORTS[1]: "089e544bf18ea0d1f8af99ef39ff75cac1ce317920f03985b82312e5af0cea08",
    "casino/api.js": "c192d6e8b1df8f49c89d9aad86704044f72fec6b8809dd14e1975e0d21e65dee",
    "casino/assets/poker-deck-ivory.webp": "af535f836589cf22f5ff48f7d0f2eda610213b601bac86f4de936bb71aa6d0f1",
    "casino/assets/pokerten-half-table.webp": "b722c935b0850d3e9db0b43ce773fdb31f782dc3ff130bfea88b29b68110f1bb",
    "casino/dealers.webp": "870bc1f283ae2bb640b1046a22f8437a27ea690a6478731e644ccc2681b6c9a7",
    "casino/shared.css": "1e87e93e7687d2bbb1d80c4fd4925be9be5d7b432c086d8c21c0170e5bd1079e",
    "casino/style.css": "7d1522000d18e1f5cf07f5c4b9d42b7d77c852c4023a446f09f00d6eca947110",
    "casino/table.html": "81105d394e1c5b588d022b783959eb4f7b883959d98ef0f49917b3ff835c33fb",
    "casino/table.js": "61bc96cf793759b30457ff5ef499f298748cf6ab2dc2b6da320cab1bc748d116",
    "casino/ui-values.js": "71de49f0429692137db2a2ce5dbd3547b44e0d117b6175821be3da9613052aac",
}

def check(condition, message):
    if not condition:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def replace(data, before, after, count=1):
    check(data.count(before) == count, "Unexpected marker: " + repr(before[:48]))
    return data.replace(before, after)

def header(page):
    start = page.index(b"function ReferenceLobbyHeader(")
    return page[start:page.index(b"function CardTableSetup(", start)]

def native_page(old, web):
    # The native and web 462 headers are identical. Preserve the native shell.
    old_header = header(old)
    check(sha(old_header) == "c1cf70b15b749aabbd9ecc801c680c5db21a3ce1076e81a10e110f7edbf39122",
          "Unexpected Android lobby")
    # A directory URL falls through to the app root in some WebView routers.
    # Disarm automatic restarts before navigating away from the club lobby.
    new_header = replace(header(web),
        b"window.location.assign('/casino/?club='+encodeURIComponent(club.id))",
        b"(window.PokerAppUpdate?.setView?.('casino-table'),window.location.assign('/casino/index.html?club='+encodeURIComponent(club.id)))", 2)
    out = replace(old, old_header, new_header)
    out = replace(out, b'app-version" content="462"', b'app-version" content="463"')
    for path in (UPDATER, *REPORTS):
        out = replace(out, path.encode() + b'?v=462"', path.encode() + b'?v=463"')
    for token in (b"__POKERTEN_NATIVE__", b"vendor/firebase.js", b"nativeAuthError",
                  b"window.PokerAppUpdate?.ready()", b"shellReady()", b".setGameContext(",
                  b"account-deletion.html", b"function watchAccountChanges(load)"):
        check(old.count(token) == out.count(token) > 0, "Lost Android behavior: " + str(token))
    check(b"setInterval(load,30000)" not in out, "Recurring report scan")
    return out

def native_api(body):
    # Reuse the signed-in native Firebase instance and its credential persistence.
    # fb.fx returns the response data itself; keep the pre- and post-call UID checks.
    marker = b"// Bind this page to one identity"
    check(body.count(marker) == 1, "Missing account binding")
    out = b"import '../vendor/firebase.js';\nconst {auth,onAuthStateChanged,fx}=window.fb;\n" + body[body.index(marker):]
    out = replace(out, b"return (await httpsCallable(fx,name,{timeout:20000})(data)).data", b"return await fx(name,data)")
    return replace(out, b"location.replace('../')", b"location.replace('../index.html')")

def bundle(previous, web):
    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(previous)) as src:
        orig = set(src.namelist())
        check(len(orig) == len(src.infolist()) == 350, "Unknown Android base")
        for cue in ("card_flip_1", "chip_single_1", "check_knock", "fold_toss_1"):
            check("assets/sounds/" + cue + ".wav" in orig, "Missing sound " + cue)
        changes = {
            "index.html": native_page(src.read("index.html"), web["index.html"]),
            UPDATER: replace(src.read(UPDATER), b"0.462.1", VERSION.encode()),
            **{k: web[k] for k in ("assets/release.json", *REPORTS)},
        }
        added = {k: v for k, v in web.items() if k.startswith("casino/")}
        added["casino/api.js"] = native_api(added["casino/api.js"])
        for key, n in (("casino/index.html", 1), ("casino/lobby.js", 2), ("casino/table.js", 2)):
            added[key] = replace(added[key], b'href="../"', b'href="../index.html"', n)
        added.update({"casino/": b"", "casino/assets/": b"", "casino/art/": b""})
        check(len(added) == 23 and orig.isdisjoint(added), "Invalid Casino file set")
        with zipfile.ZipFile(buf, "w") as dst:
            for item in src.infolist():
                name = item.filename
                dst.writestr(copy.copy(item), changes[name] if name in changes else src.read(item))
            for name, body in sorted(added.items()):
                info = zipfile.ZipInfo(name)
                info.create_system = 3
                info.external_attr = ((0o40755 << 16) | 0x10) if name.endswith("/") else (0o100644 << 16)
                dst.writestr(info, body)
        check(buf.getbuffer().nbytes <= 50_000_000, "Update exceeds Android client limit")
        with zipfile.ZipFile(buf) as dst:
            check(set(dst.namelist()) == orig | added.keys() and len(dst.namelist()) == len(orig) + len(added)
                  and dst.testzip() is None, "Invalid Android bundle")
            check({k for k in orig if dst.read(k) != src.read(k)} == changes.keys(), "Unapproved changes")
            for name, body in {**changes, **added}.items():
                check(dst.read(name) == body, "Invalid ZIP member: " + name)
    return buf.getvalue()

def pack(gallery, output):
    check(output.resolve() != gallery.resolve() and not output.is_symlink(), "Unsafe output path")
    latest = CHANNEL + "latest.json"
    with tarfile.open(gallery, "r:") as before:
        names = set(before.getnames())
        check(len(names) == len(before.getmembers()) and all(i.isdir() or i.isfile() for i in before), "Invalid Pages tree")
        def read(name):
            return before.extractfile(name).read()
        check(read("./CNAME").strip() == b"pokerten.com", "Wrong domain")
        check(sha(read(latest)) == "9517006f944602c7d4273eaa6622d64e7396320eac7ba9bcf4ccaf2088511daf",
              "Not the approved Android 462 manifest")
        config = json.loads(read(latest))
        previous = read(CHANNEL + "0.462.1-" + OLD[:16] + ".zip")
        check(config["version"] == "0.462.1" and config["runtime"] == "android-13" and
              (config["minNativeBuild"], config["maxNativeBuild"]) == (13, 15) and
              config["checksum"] == sha(previous) == OLD and config["size"] == len(previous),
              "Wrong Android release")
        web = {k: read("./" + k) for k in WEB.keys() | GALLERY}
        for k, digest in WEB.items():
            check(sha(web[k]) == digest, "Unexpected web release asset: " + k)
        check({i.name[2:] for i in before if i.isfile() and i.name.startswith("./casino/")}
              == {k for k in web if k.startswith("casino/")}, "Unknown Casino inputs")
        check(all(web[k][:4] == b"RIFF" and web[k][8:12] == b"WEBP" for k in ART)
              and len({sha(web[k]) for k in ART}) == 8 and
              b"lobby.js?v=gallery1" in web["casino/index.html"] and b"art/" in web["casino/lobby.js"],
              "Incomplete gallery")
        data = bundle(previous, web)
        digest = sha(data)
        slug = VERSION + "-" + digest[:16] + ".zip"
        check(not any(n.startswith(CHANNEL + VERSION + "-") for n in names), "Version already exists")
        config.update(version=VERSION, size=len(data), checksum=digest, url=ROOT + slug)
        delta = {latest: json.dumps(config, indent=2).encode() + b"\n", CHANNEL + slug: data}
        with tarfile.open(output, "w") as after:
            for item in before:
                if item.name != latest:
                    after.addfile(copy.copy(item), before.extractfile(item) if item.isfile() else None)
                    continue
                for name, body in delta.items():
                    entry = copy.deepcopy(item)
                    entry.name, entry.size, entry.pax_headers = name, len(body), {}
                    after.addfile(entry, io.BytesIO(body))
        with tarfile.open(output, "r:") as after:
            check(set(after.getnames()) == names | delta.keys() and len(after.getmembers()) == len(names) + 1,
                  "Unexpected Pages file list")
            for item in after:
                if not item.isfile():
                    continue
                expected = delta[item.name] if item.name in delta else read(item.name)
                check(after.extractfile(item).read() == expected, "Unexpected change: " + item.name)
    print("Verified Android 0.463.1: 5 native files patched, 20 Casino assets added; web and prior bundles unchanged.",
          file=sys.stderr)
    return config

if __name__ == "__main__":
    print(json.dumps(pack(*map(Path, sys.argv[1:])), separators=(",", ":")))
