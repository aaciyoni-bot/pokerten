"""Apply the tournament-only presentation changes to the existing web and Android bundles."""
from pathlib import Path

ROOT = Path(__file__).parent

def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Unexpected tournament table source at '+old[:90])
    return source.replace(old, new, 1)

def apply(source):
    # Share the live banner, including break and completed states, across layouts.
    start = source.index('tour && (() => {\n    if(tour.finished)return React.createElement(')
    end = source.index('})(), botEntry&&isGod', start) + len('})()')
    banner = source[start:end]
    source = once(source, banner, '!desktopTournament && tournamentBanner')
    declaration = '  const desktopTournament = desktopTable && !!tour;\n  const tournamentBanner = '+banner+';\n'
    room = '  return React.createElement("div", {\n    className: "poker-room h-full'
    source = once(source, room, declaration+room)
    source = once(source, "desktopTable && React.createElement('div',{className:'poker-desktop-heading'",
        "desktopTable && !desktopTournament && React.createElement('div',{className:'poker-desktop-heading'")
    source = once(source, "const mobilePair = !room.hasAttribute('data-desktop-client') &&",
        "const mobilePair = (!room.hasAttribute('data-desktop-client') || room.hasAttribute('data-tournament-table')) &&")
    tools = 'className: "poker-table-tools absolute left-2 z-[60] flex flex-col items-start gap-2"\n  }, '
    source = once(source, tools, tools+'desktopTournament && tournamentBanner, ')
    source = once(source, 'function pokerChipColor(', (ROOT/'values.js').read_text()+'\nfunction pokerChipColor(')
    source = once(source, '  const values = pokerChipValues(amount, unit);',
        '  const values = unit.tournamentBase ? tournamentChipValues(amount, unit.tournamentBase) : pokerChipValues(amount, unit);')
    source = once(source, '  const chipUnit = ((Number(gs.handBB)', '  const smallBlindForChips = ((Number(gs.handBB)')
    mark='  const smallBlindForChips = '
    line=next(l for l in source.splitlines() if l.startswith(mark))
    source=once(source,line,line+'''
  const tournamentChips = !!(tableState.tournamentId || tour);
  const chipUnit = tournamentChips
    ? {tournamentBase: Math.max(1, smallBlindForChips / 3, (Number(tour?.startStack) || 0) / 300)}
    : smallBlindForChips;''')
    source = once(source, '  const totalPot = round2((gs.pots || []).reduce((s, p) => s + p.amount, 0) +',
        '  const collectedPot = (gs.pots || []).reduce((s, p) => s + p.amount, 0);\n  const totalPot = round2(collectedPot +')
    source = once(source, ')))), totalPot > 0 && gs.phase', ')))), !tournamentChips && totalPot > 0 && gs.phase')
    source = once(source, '  }, formatShort(resultPot || totalPot))),',
        '''  }, formatShort(resultPot || totalPot)), tournamentChips && collectedPot > 0 && !resultPot && gs.phase !== 'waiting'
    && React.createElement('span', {className:'tournament-pot-chips', 'aria-label':'Collected pot '+formatShort(collectedPot)},
      React.createElement(CasinoChipStack, {amount:collectedPot,scale:.55,showLabel:false,unit:chipUnit}))),''')
    source = once(source, "field.removeAttribute('data-hands-fitted');","field.removeAttribute('data-hands-fitted');\n  field.removeAttribute('data-tournament-bets-placed');")
    source = once(source, 'function positionPokerCommunity(field)', (ROOT/'bets.js').read_text()+'\nfunction positionPokerCommunity(field)')
    source = once(source, '}\nconst usePokerFlightPoints =', '  positionTournamentBets(field);\n}\nconst usePokerFlightPoints =')
    source = once(source, "table.querySelector('.poker-collected-pot .pt-chip-rack')",
        "table.querySelector('.tournament-pot-chips .pt-chip-rack,.poker-collected-pot .pt-chip-rack')")
    return once(source,'</head>','<style id="tournament-pot-layout">\n'+(ROOT/'layout.css').read_text()+'</style></head>')
