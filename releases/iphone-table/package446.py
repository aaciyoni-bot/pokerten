"""Apply the portrait showdown fix to the published 445 web bundle."""
from pathlib import Path
import sys
import package445 as previous

ROOT = Path(__file__).resolve().parent
BASE = '1b76c8afdf27b9abc3c3bbdc1a682b5f28a7d76794f697b217b808404a4d1d34'
once = previous.once


def apply(source):
    source = once(source, (ROOT / 'rows.js').read_text(), (ROOT / 'rows446.js').read_text())
    # The same side-hand layout now responds to measured space as well as height.
    for height, attribute, expected in [(500, 'side', 2), (400, 'low', 5)]:
        marker = '@container iphone-felt (max-height: ' + str(height) + 'px)'
        start = source.index(marker)
        end = source.index('@container iphone-felt', start + len(marker))
        rule = source[start:end]
        if rule.count('.poker-table ') != expected:
            raise ValueError('Unrecognized compact hand rules')
        rule = rule.replace(marker, '@media (orientation: portrait)')
        rule = rule.replace('.poker-table ', '.poker-table[data-iphone-' + attribute + '-hands] ')
        source = source[:start] + rule + source[end:]
    return once(source, '</style></head>', (ROOT / 'results446.css').read_text() + '</style></head>')


if __name__ == '__main__':
    previous.build(sys.argv[1], sys.argv[2], base=BASE, version=445, patch=apply)
