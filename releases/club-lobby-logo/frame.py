"""Restore the glass frame on club cards in the published v460 web client."""
import hashlib
from pathlib import Path
import sys
import tarfile

from package import once, repack


def framed_picker(html):
    css = Path(__file__).with_name('frame.css').read_text()
    html = once(html, '</head>', f'<style id="club-picker-frame">\n{css}</style>\n</head>')
    start = html.index('function markPickerLogo(')
    end = html.index('function ProfileView(', start)
    view = html[start:end]
    view = once(view, """target.toggleAttribute('data-club-logo', type === 'load' && target.naturalWidth > 0);""",
                """const ready = type === 'load' && target.naturalWidth > 0;
    target.toggleAttribute('data-club-logo', ready);
    if (target.matches('.pu-picker-art > img')) {
      target.toggleAttribute('data-square-logo', ready && target.naturalWidth === target.naturalHeight);
    }""")

    # Share the Create card's real image with all carousel cards. A CSS ring
    # stays visible until the glass is loaded, including when offline.
    picker = 'React.createElement(window.PokerUnions.PickerCard,{club:d.c,card:unionCards[d.c.id],code:clubCode(d.c.id),owner:d.c.ownerUid===user.uid})'
    view = once(view, f'renderCard:d=>d.c?{picker}:React.createElement(React.Fragment,null,',
                'renderCard:d=>React.createElement(React.Fragment,null,')
    view = once(view, """React.createElement('img',{className:'blue-orb-skin',src:'assets/brand/club-glass-v333.webp',alt:'',draggable:false,decoding:'async'}),
        React.createElement('div',{className:'blue-orb-content'},""", """React.createElement('img',{className:'blue-orb-skin',src:'assets/brand/club-glass-v333.webp?v=461',alt:'',draggable:false,
          onLoad:e=>e.currentTarget.setAttribute('data-glass-ready',''),
          onError:e=>e.currentTarget.removeAttribute('data-glass-ready')}),
        d.c?""" + picker + """:React.createElement('div',{className:'blue-orb-content'},""")
    return html[:start] + view + html[end:]


def build(source, destination):
    with tarfile.open(source) as old:
        def read(path):
            return old.extractfile('./' + path).read().decode()

        def page(text):
            text = once(text, 'app-version" content="460"', 'app-version" content="461"')
            return once(text, 'assets/js/app-update.js?v=460"', 'assets/js/app-update.js?v=461"')

        html = read('index.html')
        if hashlib.sha256(html.encode()).hexdigest() != '0136f36646cdaeec4950db2f62241f3beb330e46648c01aa1b3c14651d6995b6':
            raise ValueError('Unexpected v460 web client')
        worker = once(read('sw.js'), 'pokerten-shell-v460', 'pokerten-shell-v461')
        repack(old, destination, {
            'index.html': page(framed_picker(html)),
            'update.html': page(read('update.html')),
            'sw.js': once(worker, "type:'POKERTEN_RELEASE',version:460", "type:'POKERTEN_RELEASE',version:461"),
            'assets/release.json': once(read('assets/release.json'), '"version": 460', '"version": 461')
        })


if __name__ == '__main__':
    build(*sys.argv[1:])
