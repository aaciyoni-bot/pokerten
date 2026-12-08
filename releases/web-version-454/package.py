"""Align the existing web release with the published 454 settlement report."""
import copy
import hashlib
import io
import json
import re
import sys
import tarfile
from pathlib import Path

OLD = 451
NEW = 454
REPORT_SHA = '8427f19dd4274ad74a4e898b1771d6422b10ac80e757b565a8a3c3b760719cca'
PAGE_SHA = '60edfbb3911ea8a04028383402c96fae7f028b833e723cf72a1957b2f774bf12'


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f'Expected a single release marker: {before!r}')
    return source.replace(before, after)


def entry(source, previous):
    for template in ['<meta name="app-version" content="{}">', 'assets/js/app-update.js?v={}']:
        source = replace_once(source, template.format(previous), template.format(NEW))
    return source


def package(source, destination):
    with tarfile.open(source) as base:
        def read(name):
            return base.extractfile('./' + name).read()

        page = read('index.html')
        if hashlib.sha256(page).hexdigest() != PAGE_SHA or hashlib.sha256(read('assets/js/clubculation.js')).hexdigest() != REPORT_SHA:
            raise ValueError('Expected the published net/share report')
        release = json.loads(read('assets/release.json'))
        native = json.loads(read('mobile-updates/android-13/latest.json'))
        if release['version'] != OLD or native['version'] != f'0.{NEW}.1':
            raise ValueError('Web or Android release changed')
        release['version'] = NEW
        worker = read('sw.js').decode()
        for template in ['pokerten-shell-v{}', "type:'POKERTEN_RELEASE',version:{}"]:
            worker = replace_once(worker, template.format(OLD), template.format(NEW))
        updates = {
            './index.html': entry(page.decode(), OLD),
            './assets/release.json': json.dumps(release, indent=2) + '\n',
            './sw.js': worker,
        }
        repair = read('update.html').decode()
        repair_version = re.search(r'<meta name="app-version" content="(\d+)">', repair)
        if not repair_version or int(repair_version[1]) > NEW:
            raise ValueError('Unexpected update page')
        updates['./update.html'] = entry(repair, repair_version[1])
        with tarfile.open(destination, 'w') as result:
            for item in base.getmembers():
                if item.name not in updates:
                    result.addfile(item, base.extractfile(item) if item.isfile() else None)
                    continue
                data = updates.pop(item.name).encode()
                member = copy.copy(item)
                member.size = len(data)
                member.pax_headers = dict(item.pax_headers)
                if 'size' in member.pax_headers:
                    member.pax_headers['size'] = str(member.size)
                result.addfile(member, io.BytesIO(data))
            if updates:
                raise ValueError('Missing release assets')


if __name__ == '__main__':
    package(*map(Path, sys.argv[1:]))
