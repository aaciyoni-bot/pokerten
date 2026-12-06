"""Release the tested DC portrait marker over the existing web and native clients."""
import json
from pathlib import Path
import subprocess
import sys
import tarfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'table-layout'))
from package import build, CHANNEL, sha

WEB = '924bf142e0858a0902d8cbb4d973ff081a9fc276d2ee9e59fbc8c422dba1ed48'
ANDROID = '62c229268bf9291147380190b68d3afaef9630e84ada03c1f10568da30fd3439'


def release(source, destination, transform):
    with tarfile.open(source) as site:
        manifest = json.load(site.extractfile('./' + CHANNEL + 'latest.json'))
        if manifest['checksum'] != ANDROID or manifest['runtime'] != 'android-13':
            raise ValueError('Unexpected Android release')
    def patch(html):
        # Use the same reviewed transform for each channel's own seat renderer.
        script = "const fs=require('node:fs');process.stdout.write(require(process.argv[1]).mobileSeats(fs.readFileSync(0,'utf8'),450));"
        result = subprocess.run(['node', '-e', script, str(transform.resolve())],
                                input=html, text=True, capture_output=True, check=True).stdout
        expected = {
            WEB: 'd326bfa12d9b7b96d7058262d2623f7cbab7cf11195472df43f2d0bcb3905f18',
            '3a2a179514c49ef75d8454406e52d4d83d37fdae2378db3a032f32547d32607f':
                '9c3b3d47c12a18cde2ff64bc669fa783e2c9d64e3d8ae33a6101b200d874cbd4',
        }
        if sha(result.encode()) != expected.get(sha(html.encode())):
            raise ValueError('Output differs from the tested table presentation')
        return result
    build(source, destination, version=450, previous=449, native_previous=444,
          base_html=WEB, web_script='app-update.js?v=449', patch=patch)


if __name__ == '__main__':
    release(*(Path(arg) for arg in sys.argv[1:]))
