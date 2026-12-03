"""Publish only the reviewed tournament presentation on top of release 439."""
from pathlib import Path
import sys

from patch440 import apply

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'table-layout'))
from package import build

if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]), version=440, previous=439,
          base_tar='c598a5b2a513960c9b3dbbbc8a4120550e5dcdca2e42ac117d72e05f01690ad7',
          web_script='app-update.js?v=439', patch=apply)
