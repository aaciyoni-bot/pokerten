"""Update the iPhone portrait presentation in the published web release."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'iphone-table'))
from package445 import build, once

BASE = 'bfdafe9f3d62ae21189e69b64474630404ffd13794bee0cf704b30056e9a5837'


def apply(page):
    page = page.replace('data-iphone-omaha', 'data-iphone-seat-layout')
    page = page.replace('anchorIPhoneOmahaHands', 'anchorIPhoneSeatHands')
    page = once(page, "  const iphoneOmaha = onIPhone", """  const gameForLayout = gs.currentGameType || setts.baseGameType;
  const tournamentPairs = !!tableState.tournament && gameForLayout === 'NLH' && layoutN !== 8 && layoutN !== 9;
  const iphoneSeatLayout = onIPhone""")
    page = once(page, "    ['Omaha 4','Omaha 5','Omaha 6'].includes(gs.currentGameType || setts.baseGameType);",
                "    (tournamentPairs || ['Omaha 4','Omaha 5','Omaha 6'].includes(gameForLayout));")
    page = page.replace('iphoneOmaha ?', 'iphoneSeatLayout ?')
    page = once(page, '  const seats = [...field.querySelectorAll(\'.poker-seat[data-omaha-slot]\')];',
                "  const pair = !field.hasAttribute('data-omaha-fan');\n  const seats = [...field.querySelectorAll('.poker-seat[data-omaha-slot]')];")
    start = page.index("  const tools = room.querySelector('.poker-table-tools'), dock = room.querySelector('.poker-action-dock');", page.index('function anchorIPhoneSeatHands'))
    end = page.index('  const used =', start)
    viewport = page[start:end]
    page = once(page, viewport, '')
    page = once(page, '  for (const seat of seats) {\n    const slot = Number(seat.dataset.omahaSlot)',
                    viewport + "  field.toggleAttribute('data-compact-seat-layout', bottom - top < 520);\n  for (const seat of seats) {\n    const slot = Number(seat.dataset.omahaSlot)")
    page = once(page, 'hero && seats.length < 7 ?', 'hero && (pair || seats.length < 7) ?')
    page = once(page, 'const left = hero ?', 'const left = hero && !pair ?')
    page = once(page, 'function tournamentBoardShift(rows, blockers, field, limit)', 'function tournamentBoardShift(rows, blockers, field, limit, low = -limit, high = limit)')
    page = once(page, '  let min = -limit, max = limit;', '  let min = low, max = high;')
    start = page.index('  if (!boxes.length) return;', page.index('function anchorIPhoneSeatHands('))
    end = page.index('  const caption=',start)
    page = once(page, page[start:end], '  if (!boardBoxes.length) return;\n' + (ROOT/'board.js').read_text())
    page = once(page, "      'data-omaha-slot':", """      'data-award-arrived': onIPhone && seatAward?.amount > 0 && !pendingAward ? 'true' : undefined,
      'data-omaha-slot':""")
    page = once(page, "resultPresentation.winnerReady && gs.lastAwards?.find(a => a.uid === p.uid)",
                "resultPresentation.winnerReady && (onIPhone ? awardGame : gs).lastAwards?.find(a => a.uid === p.uid)")
    page = once(page, '  const tableVisualRef = useRef(null);', """  const tableVisualRef = useRef(null);
  const [tableElement, setTableElement] = useState(null);
  const attachTable = React.useCallback(node => {
    tableVisualRef.current = node;
    setTableElement(node);
  }, []);""")
    page = once(page, '    ref: tableVisualRef,', '    ref: onIPhone ? attachTable : tableVisualRef,')
    start = page.index('  React.useLayoutEffect(() => {\n    const field=tableVisualRef.current;if(!field)return;')
    end = page.index('  // Remember the chips',start)
    original = page[start:end].replace('if(!field)return;', "if(!field || field.closest('.poker-room[data-iphone]'))return;")
    page = once(page, page[start:end], original + (ROOT/'viewport.js').read_text())
    return once(page, '</style></head>', (ROOT/'layout.css').read_text() + '</style></head>')


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2], base=BASE, version=448, patch=apply)
