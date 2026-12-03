"""Apply the portrait table change to each client's current compiled entry point."""
from pathlib import Path

def once(source, before, after):
    if source.count(before) != 1:
        raise ValueError('Table layout source changed at ' + before[:80])
    return source.replace(before, after, 1)

def apply(html):
    html = once(html,
        "  const heroFan = field.matches('[data-omaha-fan]')\n    ? field.querySelector('.poker-seat-hero .poker-own-fan[data-omaha-count]:not([data-hand-layout=\"rows\"])') : null;",
        """  const mobilePair = !room.hasAttribute('data-desktop-client') && !field.hasAttribute('data-omaha-fan');
  const heroFan = field.matches('[data-omaha-fan]')
    ? field.querySelector('.poker-seat-hero .poker-own-fan[data-omaha-count]:not([data-hand-layout="rows"])')
    : mobilePair && field.querySelector('.poker-seat-hero .poker-own-fan[data-card-count="2"]') || null;""")
    html = once(html, "const parts = Array.from(heroFan?.children || []).filter(el => el.offsetWidth && el.offsetHeight);",
        "const parts = Array.from(heroFan?.children || []).filter(el => el.tagName === 'SPAN' && el.offsetWidth && el.offsetHeight);")
    html = once(html, "const parts = Array.from(fan.children).filter(el=>el.offsetWidth && el.offsetHeight);",
        "const parts = Array.from(fan.children).filter(el=>(fan !== heroFan || el.tagName === 'SPAN') && el.offsetWidth && el.offsetHeight);")
    html = once(html, "    clearPokerHeroLane(field, surface, heroFit);",
        """    // Keep an opponent's plaque visibly separate from the local pair.
    const protectedLane = mobilePair && heroFit ? {...heroFit, top: heroFit.top - 18} : heroFit;
    clearPokerHeroLane(field, surface, protectedLane);""")
    html = once(html, "      center:fanned ? mid : (cards.left+cards.right)/2,",
        "      center:fanned || mobilePair && fan.dataset.cardCount === '2' ? mid : (cards.left+cards.right)/2,")
    html = once(html,"bottom: Math.min(cards.bottom, panel.top-4),",
        "bottom: mobilePair && fan.dataset.cardCount === '2' ? panel.top-5 : Math.min(cards.bottom, panel.top-4),")
    html = once(html, "    'data-table-finish': 'true',", "    'data-table-finish': 'true',\n    'data-tournament-table': tour ? 'true' : undefined,")
    for before in ["className:'bg-sky-950/85 px-3 py-2 text-center font-black'",
                   'className: "bg-sky-950/85 border-b border-sky-500/40 px-3 py-2 flex',
                   'className: "bg-purple-950/80 border-b border-purple-500/30 px-3 py-1.5 flex']:
        html = once(html, before, before.replace('bg-', 'poker-tour-banner bg-', 1))
    css = Path(__file__).with_name('portrait.css').read_text()
    return once(html, '</head>', '<style id="poker-portrait-seat-layout">\n'+css+'</style></head>')
