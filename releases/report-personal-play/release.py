"""Apply the report projection to the existing read-only callable's source."""
import importlib.util
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("report_release", HERE.parent / "settlement-summary/report-release.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)
MODULE = "agentReportRows.js"
MARKER = b"require('./agentReportRows').extendReport(module.exports);"


def verify(source):
    return subprocess.run(["node", str(HERE / "probe.cjs"), str(source)],
                          capture_output=True).returncode == 0


def patched_archive(original):
    with zipfile.ZipFile(io.BytesIO(original)) as old, tempfile.TemporaryDirectory() as temporary:
        work = Path(temporary)
        names = old.namelist()
        prefixes = [p for p in ("", "./", "functions/") if p + "legacySettlement.js" in names]
        if len(prefixes) != 1:
            raise ValueError("Unable to identify the existing report package")
        prefix = prefixes[0]
        for member in old.infolist():
            if not member.filename.startswith(prefix):
                continue
            name = member.filename[len(prefix):]
            if "/" not in name and name.endswith(".js") and member.file_size < 8 * 1024 * 1024:
                (work / name).write_bytes(old.read(member))
        if verify(work):
            print("Active report passes the personal-row and permissions checks.")
            return None
        if "--verify" in sys.argv:
            raise RuntimeError("Active report did not pass read-back verification")
        target = "legacySettlement.js"
        before = (work / target).read_bytes()
        if MARKER in before or (work / MODULE).exists():
            raise ValueError("A different agent report release is already installed")
        after = before.rstrip() + b"\n" + MARKER + b"\n"
        module = (HERE / MODULE).read_bytes()
        (work / MODULE).write_bytes(module)
        (work / target).write_bytes(after)
        if not verify(work):
            raise ValueError("The candidate cannot be verified with the active report implementation")
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as new:
            for entry in old.infolist():
                new.writestr(entry, after if entry.filename == prefix + target else old.read(entry))
            new.writestr(prefix + MODULE, module, compress_type=zipfile.ZIP_DEFLATED)
        return output.getvalue()


if __name__ == "__main__":
    publisher.patched_archive = patched_archive
    publisher.release()
