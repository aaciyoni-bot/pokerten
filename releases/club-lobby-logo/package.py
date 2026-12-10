"""Update the web club picker and DC lobby, preserving the native bundles."""
import copy
import hashlib
import io
from pathlib import Path
import sys
import tarfile


def once(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f'Unexpected client marker: {before!r}')
    return text.replace(before, after)


def clubs_page(html):
    css = Path(__file__).with_name('lobby.css').read_text()
    html = once(html, '</head>', f'<style id="club-picker-logos-and-dc">\n{css}</style>\n</head>')
    start = html.index('function ClubsView(')
    end = html.index('function ProfileView(', start)
    view = html[start:end]
    # The shared union components supply two of the card layouts. Listen only
    # within this view, including for a replacement logo on an existing card.
    view = once(view, 'function ClubsView(', '''function markPickerLogo({target, type}) {
  if (target.matches('.pu-picker-art > img, .desktop-club-enter > img, .pu-directory-grid button > img, .club-search-logo, .blue-club-logo')) {
    target.toggleAttribute('data-club-logo', type === 'load' && target.naturalWidth > 0);
  }
}
function ClubsView(''')
    view = once(view, 'className: "club-surface scrollable-content cl-page aurora-bg p-4 sm:p-8"',
                '''onLoadCapture: markPickerLogo,
    onErrorCapture: markPickerLogo,
    className: "clubs-picker club-surface scrollable-content cl-page aurora-bg p-4 sm:p-8"''')
    view = once(view, '''src: c.logo,
      alt: "",
      className: "rounded-2xl object-cover mt-3",
      style: {
        width: 72,
        height: 72,''', '''src: c.logo,
      alt: c.name,
      className: "club-search-logo rounded-2xl mt-3",
      style: {''')
    view = once(view, 'className: "text-white text-base truncate"',
                'className: "club-search-name text-white text-base truncate"')
    return html[:start] + view + html[end:]


def dealer_choice(html):
    # A mode determines the lobby category, independently of the last hand.
    start = html.index('function QuickBotTableCreate(')
    end = html.index('function PokerFullscreenButton(', start)
    view = html[start:end]
    view = once(view, 'function QuickBotTableCreate(', """const DC_GAME = 'Dealer Choice';
const DC_LABEL = 'DC · Dealer’s Choice';
function pokerLobbyGame(table) {
  const s = table.settings || {};
  if (s.spinMode) return 'spin';
  if (s.isDealerChoice || table.isDealerChoice || table.gameState?.phase === 'dc_selection' ||
      [s.baseGameType,s.pokerType,table.pokerType].some(v => v === 'DC' || v === DC_GAME || v === "Dealer's Choice")) return DC_GAME;
  return s.baseGameType || table.pokerType || 'NLH';
}
const templateLabel = tp => pokerLobbyGame(tp) === DC_GAME
  ? tp.name.replace(/^NLH(?= *·|$)/, 'DC') : tp.name;
// The server expects a valid first-hand game plus the rotation flag.
const tableMode = game => game === DC_GAME
  ? {isDealerChoice:true, baseGameType:'NLH', spinMode:false}
  : {isDealerChoice:false, baseGameType:game};
function QuickBotTableCreate(""")
    view = once(view, "const games = ['NLH',", "const games = ['NLH', DC_GAME,")
    view = once(view, "const gameLabel = game === 'NLH'", "const gameLabel = game === DC_GAME ? 'DC' : game === 'NLH'")
    view = once(view, "name:title, baseGameType:game,", "name:title, ...tableMode(game),")
    view = once(view, "'aria-label':'Quick table game',", "'aria-label':'Quick table game', 'data-dc-game':game === DC_GAME,")
    view = once(view, "g === 'NLH' ? 'Texas Hold’em (NLH)'", "g === DC_GAME ? DC_LABEL : g === 'NLH' ? 'Texas Hold’em (NLH)'")
    view = once(view, 'function additionalTableName(t){', """function additionalTableName(t){
  if (pokerLobbyGame(t) === DC_GAME) return 'DC · '+formatShort(t.settings?.blinds)+'/'+formatShort((t.settings?.blinds||0)*2);""")
    view = once(view, "const game=t.settings?.spinMode?'spin':t.settings?.isDealerChoice?'Dealer Choice':t.settings?.baseGameType||t.pokerType||'NLH';",
                "const game=pokerLobbyGame(t);")
    view = once(view, "const GAME_ORDER = ['NLH',", "const GAME_ORDER = [DC_GAME, 'NLH',")
    view = once(view, "GAME_ORDER.indexOf((t.settings || {}).baseGameType || 'NLH')", "GAME_ORDER.indexOf(pokerLobbyGame(t))")
    a = view.index("  const lobbyGame = settings =>")
    b = view.index("  const lobbyVariantLabel =", a)
    view = view[:a] + """  const displayTableName = (s,game) => game === DC_GAME ? 'DC' : s.tableName || lobbyVariantLabel(game,s);
  const ALL_POKER_VARIANTS = [DC_GAME, 'NLH', 'Omaha 4', 'Omaha 5', 'Omaha 6', 'Omaha 7', 'Pineapple'];
""" + view[b:]
    view = once(view, 'lobbyGame(t.settings) === v', 'pokerLobbyGame(t) === v')
    view = once(view, 'lobbyGame(t.settings) === pokFilter', 'pokerLobbyGame(t) === pokFilter')
    view = once(view, 'const shownPoker = [...filteredPoker.filter(t=>!t.settings?.isDealerChoice),...filteredPoker.filter(t=>t.settings?.isDealerChoice)];',
                'const shownPoker = [...filteredPoker.filter(t=>pokerLobbyGame(t)===DC_GAME),...filteredPoker.filter(t=>pokerLobbyGame(t)!==DC_GAME)];')
    view = once(view, "s.tableName || variantLabel(s.baseGameType || 'NLH', s);", "pokerLobbyGame(t)===DC_GAME ? 'DC' : s.tableName || variantLabel(s.baseGameType || 'NLH', s);")
    view = once(view, 'tp.settings.spinMode ? "spin" : lobbyGame(tp.settings)', 'pokerLobbyGame(tp)')
    view = once(view, "openingTemplate === tp.name ? 'Opening…' : tp.name", "openingTemplate === tp.name ? 'Opening…' : templateLabel(tp)")
    view = once(view, 'const gt = lobbyGame(s);', 'const gt = pokerLobbyGame(t);')
    view = once(view, 's.isDealerChoice && (index===0 || !shownPoker[index-1].settings?.isDealerChoice)', 'gt===DC_GAME && index===0')
    view = once(view, "tables:pokerTables,call:pokerCommand,onOpen:onJoinPoker", "tables:pokerTables,tableGame:pokerLobbyGame,variant:pokFilter,call:pokerCommand,onOpen:onJoinPoker")
    # Replace the nested checkbox with one mutually exclusive selector.
    a = view.index('    label: "Base game type"')
    b = view.index('    label: "Blinds — SB', a)
    view = view[:a] + """    label: "Game type"
  }, React.createElement("select", {
    'aria-label':'Game type', 'data-dc-game':s.isDealerChoice,
    value: s.isDealerChoice ? DC_GAME : s.baseGameType,
    onChange: e => {
      const game = e.target.value;
      setS(prev => normalizePlo7({...prev, ...tableMode(game)}));
    },
    className: sel
  }, React.createElement('option',{value:DC_GAME},DC_LABEL),
    Object.keys(GAME_CARDS).map(g => React.createElement("option", {key:g,value:g},
      g === 'Omaha 7' ? 'OMAHA 7 · PLO7' : g, " (", GAME_CARDS[g], " cards)"))),
    s.isDealerChoice && React.createElement('p',{className:'dc-game-hint'},'The dealer chooses the game when the buttons meet.')), React.createElement(Field, {
""" + view[b:]
    view = once(view, "const normalizePlo7 = next => next.baseGameType === 'Omaha 7'", """const normalizePlo7 = next => next.isDealerChoice
    ? {...next, spinMode:false, maxPlayers:Math.min(7, Number(next.maxPlayers)||6), autoStart:Math.min(7, Number(next.autoStart)||2), showcaseBots:next.showcaseBots==='full'?'full':Math.min(Number(next.showcaseBots)||0,7)}
    : next.baseGameType === 'Omaha 7'""")
    view = once(view, "n => s.baseGameType !== 'Omaha 7' || n <= 5", "n => s.isDealerChoice ? n <= 7 : s.baseGameType !== 'Omaha 7' || n <= 5")
    view = once(view, "checked: !!s.spinMode,\n    disabled: s.baseGameType", "checked: !!s.spinMode,\n    disabled: s.isDealerChoice || s.baseGameType")
    view = once(view, "tplName.trim() || s.baseGameType +", "tplName.trim() || (s.isDealerChoice ? 'DC' : s.baseGameType) +")
    view = once(view, "}, tp.name), React.createElement(\"button\", {", "}, templateLabel(tp)), React.createElement(\"button\", {")
    view = once(view, "normalizePlo7({...prev, ...tp.settings})", "normalizePlo7({...prev, isDealerChoice:false, ...tp.settings})")
    view = view.replace('normalizePlo7', 'normalizeTable')
    return once(html[:start]+view+html[end:], 'poker-union-tables.js?v=457', 'poker-union-tables.js?v=460')


def union_tables(js):
    js = once(js, 'function Tables({club,user,tables,call,', 'function Tables({club,user,tables,tableGame,variant,call,')
    js = once(js, 'const partner=(resource.data?.tables||[]).filter(t=>t.clubId!==clubId);', """const gameOf=tableGame || (t=>t.settings?.isDealerChoice?'Dealer Choice':t.settings?.baseGameType||'NLH');
    const dc=t=>gameOf(t)==='Dealer Choice';
    const partner=(resource.data?.tables||[]).filter(t=>t.clubId!==clubId &&
      (!variant || variant==='all' || variant==='live' || gameOf(t)===variant));""")
    a = js.index('    const game=t=>')
    b = js.index("    return h('section'", a)
    js = js[:a] + """    const game=t=>dc(t)?'DC':gameOf(t);
    const name=t=>dc(t)?'DC':t.settings?.tableName||t.settings?.name||game(t);
""" + js[b:]
    js = once(js, '...partner.filter(t=>!t.settings?.isDealerChoice),...partner.filter(t=>t.settings?.isDealerChoice)',
              '...partner.filter(dc),...partner.filter(t=>!dc(t))')
    js = once(js, "'data-lobby-game':t.settings?.isDealerChoice?", "'data-lobby-game':dc(t)?")
    js = once(js, "t.settings?.isDealerChoice&&(index===0||!all[index-1].settings?.isDealerChoice)", "dc(t)&&index===0")
    return once(js, "'The Union Master has no shared cash tables available.'", "variant&&variant!=='all'?'No matching shared tables.':'The Union Master has no shared cash tables available.'")


def build(source, destination):
    with tarfile.open(source) as old:
        def read(path):
            return old.extractfile('./' + path).read().decode()

        def page(text):
            text = once(text, 'app-version" content="459"', 'app-version" content="460"')
            return once(text, 'assets/js/app-update.js?v=459"', 'assets/js/app-update.js?v=460"')

        for name, digest in {
            'index.html': '4719f8c69f181311cf74f767030788e0dac8e2cde12b0615c0ea91e773372127',
            'assets/js/poker-union-tables.js': '3d009cc7e9d2629ab3eec5df6d183054a0797277f6332485bd0df2283c0784d3'
        }.items():
            if hashlib.sha256(read(name).encode()).hexdigest() != digest:
                raise ValueError(f'Unexpected v459 file: {name}')
        worker = once(read('sw.js'), 'pokerten-shell-v459', 'pokerten-shell-v460')
        updates = {
            'index.html': page(dealer_choice(clubs_page(read('index.html')))),
            'assets/js/poker-union-tables.js': union_tables(read('assets/js/poker-union-tables.js')),
            'update.html': page(read('update.html')),
            'sw.js': once(worker, "type:'POKERTEN_RELEASE',version:459", "type:'POKERTEN_RELEASE',version:460"),
            'assets/release.json': once(read('assets/release.json'), '"version": 459', '"version": 460')
        }
        repack(old, destination, updates)


def repack(old, destination, updates):
    """Keep all unrelated assets and native packages unchanged."""
    with tarfile.open(destination, 'w') as new:
        for item in old:
            content = updates.pop(item.name.removeprefix('./'), None)
            if content is None:
                new.addfile(item, old.extractfile(item) if item.isfile() else None)
                continue
            data = content.encode()
            entry = copy.copy(item)
            entry.size = len(data)
            entry.pax_headers = dict(item.pax_headers)
            if 'size' in entry.pax_headers:
                entry.pax_headers['size'] = str(entry.size)
            new.addfile(entry, io.BytesIO(data))
        if updates:
            raise ValueError('Incomplete web release')


if __name__ == '__main__':
    build(*sys.argv[1:])
