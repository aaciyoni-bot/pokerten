"""Apply the folded-hand style to the published web and Android clients."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'table-layout'))
from package import build, once


def apply(html):
    css = Path(__file__).with_name('hand.css').read_text()
    return once(html, '</head>', f'<style id="poker-folded-hand-style">\n{css}</style>\n</head>')


if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:])
    build(source, destination, version=451, previous=450,
          base_html='1fffdadc4eeb5fe5d89d18eb3759727d91d4cfe24e3f817d0a5fb60c59c890e9',
          web_script='app-update.js?v=450', patch=apply)
