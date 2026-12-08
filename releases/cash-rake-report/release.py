import importlib.util
from pathlib import Path
import sys
import build

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('report_release', HERE.parent/'settlement-summary/report-release.py')
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)
if __name__ == '__main__':
    publisher.patched_archive = lambda original: build.patched_archive(original,'--verify' in sys.argv)
    publisher.release()
