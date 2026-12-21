"""Localize casino headings and the eight game titles, and refresh their module URLs."""
from hashlib import sha256
from pathlib import Path
import json
import subprocess


HEBREW_TITLES = {
    'ultimate': 'אולטימייט טקסס הולדם',
    'novo': 'נובו פוקר',
    'russian': 'פוקר רוסי',
    'three': 'פוקר שלושה קלפים',
    'caribbean': 'קריביאן סטאד',
    'holdem': 'קזינו הולדם',
    'blackjack': 'בלאק ג׳ק',
    'baccarat': 'באקרה',
}

_BASE = """names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};"""
_HE = """
try {
  if (localStorage.getItem('pkUiLanguage') === 'he') {
    Object.assign(names, %s);%s
  }
} catch (_) { /* Keep the original titles when storage is unavailable. */ }
"""
_HE_LOBBY = """
    document.title = 'POKERTEN · קזינו';
    for (const label of document.querySelectorAll('.casino-nav .brand small, #welcome-title em')) {
      label.lang = 'he';
      label.dir = 'rtl';
      label.textContent = 'קזינו';
    }
    const arrival = document.querySelector('#casino-arrival');
    if (arrival) {
      arrival.setAttribute('aria-label', document.title);
      arrival.querySelector('.arrival-meter')?.setAttribute('aria-label', 'כניסה לקזינו');
      const copy = arrival.querySelector('.arrival-copy');
      if (copy) {
        copy.lang = 'he';
        copy.dir = 'rtl';
        copy.textContent = 'כניסה לקזינו…';
      }
    }"""


def patch_casino(root: Path) -> set[str]:
    files = {}
    for page, script, versions in (
        ('index', 'lobby', ('47811',)),
        ('table', 'table', ('502-a3ccffd339d3', '502-459e3a16c7a6')),
        ('world483', 'world483', ('502-b883dcc3b33f',)),
    ):
        module = 'casino/' + script + '.js'
        document = 'casino/' + page + '.html'
        source = (root / module).read_bytes()
        html = (root / document).read_bytes()
        anchor = _BASE.encode('utf-8')
        version = '47811' if script == 'lobby' else '502-' + sha256(source).hexdigest()[:12]
        old = f'src="{script}.js?v={version}"'.encode()
        if version not in versions or source.count(anchor) != 1 or html.count(old) != 1:
            raise ValueError('Unexpected casino title map or module URL in ' + document)
        names = json.dumps(HEBREW_TITLES, ensure_ascii=False, separators=(',', ':'))
        snippet = _HE % (names, _HE_LOBBY if script == 'lobby' else '')
        if snippet.encode() in source:
            raise ValueError('Casino already localized in ' + module)
        updated = source.replace(anchor, anchor + snippet.encode('utf-8'), 1)
        subprocess.run(['node', '--input-type=module', '--check', '-'], input=updated, check=True)
        digest = sha256(updated).hexdigest()[:12]
        new = f'src="{script}.js?v=519-{digest}"'.encode()
        files[module] = updated
        files[document] = html.replace(old, new, 1)
    for name, data in files.items():
        (root / name).write_bytes(data)
    return set(files)
