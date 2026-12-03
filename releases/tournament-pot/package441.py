"""Release the measured tournament pot placement over the published 440 clients."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent/'table-layout'))
from package import build, once

def apply(source):
    source = once(source, 'function positionTournamentBets(field)', (ROOT/'pot-position.js').read_text()+'\nfunction positionTournamentBets(field)')
    source = once(source, "  field.removeAttribute('data-tournament-bets-placed');",
        """  field.removeAttribute('data-tournament-bets-placed');
  const pot = field.querySelector('.poker-total-pot');
  if (pot?.style.translate) pot.style.removeProperty('translate');""")
    source = once(source, '  positionTournamentBets(field);', '  placeTournamentPot(field);\n  positionTournamentBets(field);')
    marker = "  const tournamentBanner = tour &&"
    source = once(source, marker, """  const headerPot = (totalPot > 0 || resultPot > 0) && gs.phase !== 'waiting' && !(resultPot > 0 && potPaid)
    && React.createElement('span', {className:'tournament-pot-overflow',dir:'ltr'}, 'Total Pot ',formatShort(resultPot || totalPot));
"""+marker)
    source = once(source, '), tourStandBtn, tour.finished &&', '), tourStandBtn, headerPot, tour.finished &&')
    return once(source, '<style id="tournament-pot-layout">', """<style id="tournament-pot-layout">
.poker-room[data-tournament-table] .poker-total-pot { transition-property: none !important; }
.tournament-pot-overflow { display: none; }
.poker-room:has(.poker-table[data-pot-in-header]:not(.poker-on-break) .poker-total-pot:not([data-settled="paid"])) .tournament-pot-overflow { display: inline-block; color: #ffe59c; }
.poker-table[data-pot-in-header] .poker-total-pot { visibility: hidden; }""")

if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]), version=441, previous=440,
          base_tar='978967f5a9a3f7dfa9b4a005ebebecf22ed3d40594e5886e90bc0183c541a7a8',
          web_script='app-update.js?v=440', patch=apply)
