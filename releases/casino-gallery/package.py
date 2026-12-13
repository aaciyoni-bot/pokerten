"""Apply the Casino gallery to the verified web 463 archive, never a root checkout.

Usage: python3 -B package.py BASE_TAR CLIENT_DIR OUTPUT_TAR
Standard output: JSON mapping public URLs (relative to the site root) to SHA-256.
"""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile


BASE_SHA256 = "97bcd72d9a63e09e1fb65e58a126ee0c33d13378247c55ee06526aea3e3e192a"
ANDROID_SHA256 = "7d150821c1355a2d9cb3de20ae277ec555b052ce850ac6b76759761f5e14174f"
OLD_LOBBY = {
    "table.html": "bf4d663d9f6ebee965dde602c4f0c7d9b7defac2d858f1f804a05fe9ef383b67",
    "table.js": "a75d5c9c2591b1d92cdfac8f41bd2dcc04f4472931a7267983eca071fa8ed45b",
    "index.html": "fb961dba5892af5f3ac4d91d81d029206514dd5b8fc79cc76a39f74e2cfe4409",
    "casino-lobby.css": "db2c77d156fbba4b7443be5fb9e1cdb08f2aa2bec5e80bf321a812dc460ac4be",
    "lobby.js": "61165e85de033a84d33827a9c34a3ff488fc450dc794a84070ed309fd4c76c8e",
}
GAMES = ("ultimate", "novo", "russian", "three", "caribbean", "holdem", "blackjack", "baccarat")
IMAGES = tuple("art/" + game + ".webp" for game in GAMES)
CHANNEL = "mobile-updates/android-13/"


def check(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load_overlay(client):
    changes = {}
    check(not client.is_symlink() and not (client / "art").is_symlink(), "Invalid client directory")
    for relative in (*OLD_LOBBY, *IMAGES):
        file = client / relative
        check(file.is_file() and not file.is_symlink(), "Missing or linked file: " + relative)
        data = file.read_bytes()
        check(data and sha(data) != OLD_LOBBY.get(relative), "Missing change: " + relative)
        if relative in IMAGES:
            check(data[:4] == b"RIFF" and data[8:12] == b"WEBP" and
                  int.from_bytes(data[4:8], "little") + 8 == len(data) and
                  data[12:16] in (b"VP8 ", b"VP8L", b"VP8X"), "Invalid WebP: " + relative)
        changes["./casino/" + relative] = data
    check(len({sha(changes["./casino/" + f]) for f in IMAGES}) == 8, "Duplicate artwork")
    html = changes["./casino/index.html"].decode()
    check(all(f + "?v=gallery1" in html for f in ("casino-lobby.css", "lobby.js")),
          "Missing gallery cache keys")
    js = changes["./casino/lobby.js"].decode()
    check(all(s in js for s in ("table.html", "pkCasinoBetaGate", "sharedGames", "encodeURIComponent")),
          "Missing club routing or access control")
    return changes


def pack(base, client, output):
    check(base.resolve() != output.resolve() and not output.is_symlink(), "Unsafe output path")
    with base.open("rb") as src:
        check(hashlib.file_digest(src, "sha256").hexdigest() == BASE_SHA256, "Unrecognized Pages archive")
    changes = load_overlay(client)
    art_dir = "./casino/art"
    with tarfile.open(base, "r:") as old:
        previous = set(old.getnames())
        check(len(previous) == len(old.getmembers()), "Duplicate entries")
        check(not any(p == art_dir or p.startswith(art_dir + "/") for p in previous), "Art path exists")
        check(previous.intersection(changes) == {"./casino/" + p for p in OLD_LOBBY}, "Lobby mismatch")
        for name, expected in OLD_LOBBY.items():
            check(sha(old.extractfile("./casino/" + name).read()) == expected, "Stale lobby: " + name)
        check(old.extractfile("./CNAME").read().strip() == b"pokerten.com", "Wrong domain")
        check(json.load(old.extractfile("./assets/release.json"))["version"] == 463, "Wrong web version")
        manifest = json.load(old.extractfile("./" + CHANNEL + "latest.json"))
        check(manifest["version"] == "0.462.1" and manifest["checksum"] == ANDROID_SHA256 and
              manifest["runtime"] == "android-13", "Unexpected Android manifest")
        bundle = "./" + CHANNEL + "0.462.1-" + ANDROID_SHA256[:16] + ".zip"
        check(sha(old.extractfile(bundle).read()) == ANDROID_SHA256, "Wrong Android package")

        with tarfile.open(output, "w") as new:
            for member in old:
                check(member.isfile() or member.isdir(), "Links not permitted")
                if member.name not in changes:
                    new.addfile(copy.copy(member), old.extractfile(member) if member.isfile() else None)
                    continue
                data = changes[member.name]
                entry = copy.deepcopy(member)
                entry.size, entry.pax_headers = len(data), {}
                new.addfile(entry, io.BytesIO(data))
            mtime = old.getmember("./casino/index.html").mtime
            directory = tarfile.TarInfo(art_dir + "/")
            directory.type, directory.mode, directory.mtime = tarfile.DIRTYPE, 0o755, mtime
            new.addfile(directory)
            for path in sorted(changes.keys() - previous):
                entry = tarfile.TarInfo(path)
                entry.size, entry.mode, entry.mtime = len(changes[path]), 0o644, mtime
                new.addfile(entry, io.BytesIO(changes[path]))

        with tarfile.open(output, "r:") as new:
            expected = previous | changes.keys() | {art_dir}
            check(set(new.getnames()) == expected and len(new.getmembers()) == len(expected), "Unexpected entries")
            for member in new:
                if member.isdir():
                    continue
                path = member.name
                expected_data = changes[path] if path in changes else old.extractfile(path).read()
                check(new.extractfile(member).read() == expected_data, "Unexpected content: " + path)

            # Hash the actual public asset paths, including the browser's cache keys.
            results = {}
            for path in changes:
                key = path[2:]
                if key in ("casino/lobby.js", "casino/casino-lobby.css"):
                    key += "?v=gallery1"
                if key == "casino/table.js":
                    key += "?v=463a"
                results[key] = sha(changes[path])
            results["casino/"] = results["casino/index.html"]
            for key in ("index.html", "assets/release.json", "sw.js?v=463", "assets/js/clubculation.js?v=463",
                        "assets/js/poker-settlement-ui.js?v=463", "casino/api.js",
                        "assets/sounds/zynga-23-29-705/catalog.json", "assets/sounds/zynga-23-29-705/bank-00.bin",
                        "assets/sounds/zynga-23-29-705/bank-01.bin", CHANNEL + "latest.json"):
                results[key] = sha(new.extractfile("./" + key.split("?")[0]).read())
    print("Verified: 3 lobby + 2 table runtime replacements, 8 new WebPs, all other files identical to web 463.", file=sys.stderr)
    return results


if __name__ == "__main__":
    print(json.dumps(pack(*map(Path, sys.argv[1:])), sort_keys=True, separators=(",", ":")))
