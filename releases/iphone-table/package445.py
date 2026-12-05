"""Apply the iPhone portrait tournament presentation to the published website."""
from pathlib import Path
import copy
import hashlib
import io
import sys
import tarfile

ROOT = Path(__file__).resolve().parent
BASE = '760b71d29dffb30f9c5f1eb743adb0a6c7fa09f97d068cd842f821ed4081597a'


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Unrecognized release near ' + old[:60])
    return source.replace(old, new, 1)


def apply(source):
    source = once(source, '  const slotXY = s => {', """  const iphoneRail = onIPhone && !desktopTable && railSeated && !!tableState.tournament &&
    (layoutN === 8 || layoutN === 9) && (gs.currentGameType || setts.baseGameType) === 'NLH';
  const slotXY = s => {""")
    source = once(source, "    'data-iphone': onIPhone ?", "    'data-iphone-rail': iphoneRail || undefined,\n    'data-iphone': onIPhone ?")
    source = once(source, '    const topSeat = parseFloat(seatPos(i).top) < 34;', """    const slot = slotOf(i);
    const centerSeat = layoutN === 9 && slot === 4;
    const railRow = Math.min(slot, layoutN - 1 - slot, 3);
    const iphoneRow = iphoneRail ? 'var(--iphone-row-' + railRow + ')' : undefined;
    const topSeat = parseFloat(seatPos(i).top) < 34;""")
    source = once(source, '      style: isMe ? {\n        \'--poker-card-count\'', """      'data-iphone-row': iphoneRail ? railRow : undefined,
      'data-iphone-side': iphoneRail ? (centerSeat ? 'center' : slot < 4 ? 'left' : 'right') : undefined,
      style: isMe ? {
        '--iphone-row': iphoneRow,
        '--poker-card-count'""")
    source = once(source, '        ...seatPos(i),', "        ...seatPos(i),\n        '--iphone-row': iphoneRow,")
    tour_name = '"🏆 ", tour.name, " · Round "'
    final_label = "iphoneRail && tour.final && React.createElement('span',{className:'poker-iphone-final-label'},'Final table · ')"
    source = once(source, tour_name, '"🏆 ", ' + final_label + ', tour.name, " · Round "')
    source = once(source, "}, decisionText), godBadge, !desktopTable", """}, decisionText), iphoneRail && p.bet > 0 &&
      React.createElement('span',{className:'iphone-seat-bet',dir:'ltr'},'Bet ',formatShort(p.bet)), godBadge, !desktopTable""")
    source = once(source, 'function positionPokerCommunity(field) {', (ROOT/'rows.js').read_text() + '\nfunction positionPokerCommunity(field) {')
    mark = '  const mobilePair = (!room.hasAttribute'
    source = once(source, mark, """  if (room.hasAttribute('data-iphone-rail') && window.matchMedia('(orientation: portrait)').matches) {
    // Card fans and labels share one seat anchor; only the independent bet markers need fitting.
    const community = field.querySelector('.poker-community');
    community?.style.removeProperty('--poker-board-shift');
    const before = field.hasAttribute('data-pot-in-header');
    placeIPhoneTournamentRows(field);
    if (before !== field.hasAttribute('data-pot-in-header')) placeIPhoneTournamentRows(field);
    positionTournamentBets(field);
    return;
  }
""" + mark)
    source = once(source, "  if (pot) {\n    const p = rect(pot);", "  if (pot && !(room.hasAttribute('data-iphone-rail') && field.hasAttribute('data-pot-in-header'))) {\n    const p = rect(pot);")
    return once(source, '</head>', '<style id="iphone-tournament-rail">\n' + (ROOT/'layout.css').read_text() + '</style></head>')


def build(src, dest, *, base=BASE, version=444, patch=apply):
    with tarfile.open(src) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./' + path).read()
        html = read('index.html')
        if hashlib.sha256(html).hexdigest() != base:
            raise ValueError('Active website changed')
        def bump(text, template):
            return once(text, template.format(version), template.format(version + 1))

        page = bump(patch(html.decode()), '<meta name="app-version" content="{}">')
        worker = bump(read('sw.js').decode(), 'pokerten-shell-v{}')
        changes = {
            'index.html': bump(page, 'app-update.js?v={}'),
            'sw.js': bump(worker, "type:'POKERTEN_RELEASE',version:{}"),
            'assets/release.json': bump(read('assets/release.json').decode(), '"version": {}'),
        }
        for member in old:
            name = member.name.removeprefix('./')
            if name in changes:
                body = changes.pop(name).encode()
                info = copy.deepcopy(member)
                info.size = len(body)
                if 'size' in info.pax_headers:
                    info.pax_headers['size'] = str(info.size)
                new.addfile(info, io.BytesIO(body))
            else:
                new.addfile(member, old.extractfile(member) if member.isfile() else None)
        if changes:
            raise ValueError('Incomplete web artifact')


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
