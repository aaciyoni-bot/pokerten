from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'iphone-table'))
from package445 import build, once

BASE = '319711addfdcd9d6002b1d83a414939a6f87c8020ac42d807a2595457c711df7'


def apply(source):
    # Reuse the same pot anchor for both table layouts.
    start = source.index("  const pot=community.querySelector('.poker-total-pot'),chips=field.querySelector('.poker-collected-pot');")
    end = source.index('  if (reservedHero)', start)
    pot_placement = source[start:end]
    source = once(source, pot_placement, '  positionCollectedChips(field, community, base);\n')
    marker = 'function fitPokerHand(hand, field, obstacles) {'
    source = once(source, marker, 'function positionCollectedChips(field, community, base) {\n  if (!community) return;\n' + pot_placement + '}\n' + marker)
    marker = 'function positionPokerCommunity(field) {'
    source = once(source, marker, (ROOT / 'anchor.js').read_text() + '\n' + marker)
    marker = "  const mobilePair = (!room.hasAttribute"
    source = once(source, "function positionTournamentBets(field) {\n  const room = field.closest('[data-tournament-table]');",
                  "function positionTournamentBets(field, room = field.closest('[data-tournament-table]')) {")
    source = once(source, marker, """  if (field.hasAttribute('data-iphone-omaha') && window.matchMedia('(orientation: portrait)').matches) {
    anchorIPhoneOmahaHands(field, surface);
    positionCollectedChips(field, field.querySelector('.poker-community'), surface);
    positionTournamentBets(field, room);
    return;
  }
""" + marker)
    marker = "  const owners = new Map([...field.querySelectorAll('.poker-seat[data-player-uid]')"
    source = once(source, marker, """  if (field.hasAttribute('data-iphone-omaha')) {
    const chips = field.querySelector('.poker-collected-pot');
    if (chips && chips.offsetWidth) obstacles.push(rect(chips));
  }
""" + marker)
    marker = '  const iphoneRail = onIPhone'
    source = once(source, marker, """  const iphoneOmaha = onIPhone && !desktopTable && railSeated && !!iPhoneOmahaSeats[layoutN] &&
    ['Omaha 4','Omaha 5','Omaha 6'].includes(gs.currentGameType || setts.baseGameType);
""" + marker)
    marker = "    'data-omaha-fan':"
    source = once(source, marker, """    'data-iphone-omaha': iphoneOmaha ? (layoutN >= 7 ? 'dense' : 'standard') : undefined,
""" + marker)
    marker = "      'data-iphone-row': iphoneRail"
    source = once(source, marker, "      'data-omaha-slot': iphoneOmaha ? iPhoneOmahaSeats[layoutN][slot] : undefined,\n" + marker)
    return once(source, '</style></head>', (ROOT / 'layout.css').read_text() + '</style></head>')


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2], base=BASE, version=446, patch=apply)
