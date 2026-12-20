"""Restrict host-side staff controls and displays outside the Rummy bridge."""
def apply(source):
    def one(needle, replacement):
        nonlocal source
        n = source.count(needle)
        if n != 1:
            raise ValueError(f'Host guard expected one match, found {n}: {needle[:75]}')
        source = source.replace(needle, replacement, 1)

    def gate(expr, prefix="isGodUser(user)&&"):
        one(expr, prefix+expr)

    # A separate staff permission must never replace management or host checks.
    gate("uid && canManageGame(user,'poker') && table?.type==='poker'")
    one('if (!canConfigureBotLobby(user, clubSettings))', 'if (!isGodUser(user) || !canConfigureBotLobby(user, clubSettings))')
    one('  const allowed = canManageGame(user, \'poker\');',
        "  const allowed = isGodUser(user) && canManageGame(user, 'poker');")
    one('if (!allowed || requestLock.current || !valid)', "if (!allowed || !isGodUser(user) || !canManageGame(user,'poker') || requestLock.current || !valid)")
    gate("fillTable&&canManageGame(user,'poker')&&React.createElement(BotBuyInDialog")
    gate("!unionMemberHostBlocked && canManageGame(user,'poker') && React.createElement(\"details\", {className:\"reference-table-management\"}", "(isGodUser(user)||pokerTpls.length>0)&&")
    gate("canManageGame(user,'poker') && !t.tournamentId && !s.spinMode && !t.closeRequested && seated<cap")
    fill = 'const fillFromLobby=async(t,amount,expectedSeats)=>{'
    one(fill, fill+"\n    if(!isGodUser(user)||!canManageGame(user,'poker'))return;")
    gate('React.createElement("p",{className:"text-xs text-slate-400"},"Add and remove bots from the table controls.")')
    one('}, "Remove")))), canOperateClubTables() && React.createElement("div", {',
        '}, "Remove")))), isGodUser(user) && canOperateClubTables() && React.createElement("div", {')
    switch = "await pokerCommand('pkClubSettings',{clubId:CLUB_ID,patch:{botsAuto:e.target.checked}});"
    one(switch, 'if (!isGodUser(user) || !canOperateClubTables()) return;\n        '+switch)
    one('Bot accounts are kept — re-open the tables you want.', 'Automated accounts are retained. Reopen tables as needed.')
    gate("u.isBot ? 'ring-1 ring-purple-500'")
    one('u.username, u.isBot && React.createElement("span",', 'u.username, isGodUser(user) && u.isBot && React.createElement("span",')
    one("['Bot rake (excluded from income)',formatMoney(botRake)]",
        "[isGodUser(user)?'Bot rake (excluded from income)':'Excluded rake (outside income)',formatMoney(botRake)]")

    # Keep normal table creation available. A saved template or a stale form
    # must not silently ask for a showcase or configure automated seats.
    anchor = "function QuickBotTableCreate({user, clubSettings, showToast}) {"
    one(anchor, """function pt516ManageSeats(user) {
  return isGodUser(user) && canManageGame(user,'poker');
}
function pt516TableOptions(user, options) {
  if (pt516ManageSeats(user)) return options;
  const copy = {...options};
  for (const key of ['botRotation','botCount','botBuyIn','botsAuto','showcaseBots','botFill']) delete copy[key];
  return copy;
}
"""+anchor)
    one("const st = tp.settings || {};", "const st = pt516TableOptions(user,tp.settings || {});")
    one("const [s, setS] = useState({\n    baseGameType: 'NLH',", "const [draft516, setS] = useState({\n    baseGameType: 'NLH',")
    anchor = 'const normalizeTable = next => next.isDealerChoice'
    one(anchor, 'const s=pt516TableOptions(user,draft516);\n  '+anchor)
    anchor = "try{await pokerCommand('pkTableCreate',{manual:true,clubId:CLUB_ID,...(ownsMaster&&shareUnion"
    one(anchor, 'const s=pt516TableOptions(user,draft516);\n'+anchor)
    gate('React.createElement(Field, {\n    label: "🤖 Showcase table', 'pt516ManageSeats(user)&&')
    gate("!s.spinMode&&React.createElement(Field,{label:'Bot rotation'}", 'pt516ManageSeats(user)&&')
    gate("!!s.showcaseBots&&!s.spinMode&&React.createElement(BotBuyInField", 'pt516ManageSeats(user)&&')

    # Tournament management, including the submit-time recheck.
    one('...window.TournamentPrizes.createSettings(opts),earlyRegistrationBonusPct',
        "...window.TournamentPrizes.createSettings(pt516ManageSeats(user)?opts:{...opts,botFill:false}),earlyRegistrationBonusPct")
    one('botFill: !!opts.botFill,', 'botFill: isGodUser(user)&&!!opts.botFill,')
    anchor = 'const fillBots = async tor => {'
    one(anchor, anchor+'\n    if(!isGodUser(user)||!canManageGame(user,tor.game))return;')
    one('" players per table")), React.createElement("label", {',
        '" players per table")), isGod && React.createElement("label", {')
    gate("(tor.status === 'reg' || tor.game === 'poker' && tourLateRegOpen(tor)) && canManageGame(user, tor.game) && React.createElement(\"button\", {", 'isGod && ')
    one('Applies to players and bots. Late entries', 'Applies to all participants. Late entries')
    one('The closing time applies to players, re-entries and bots.', 'The closing time applies to all participants and re-entries.')
    one('Players, re-entries and bots can join through the selected level; registration closes as that level ends.', 'All participants, including re-entries, can join through the selected level. Registration closes as that level ends.')
    one('Bots use mixed playing styles and the same entry rules.', 'The same entry rules apply to all participants.')
    one('Players, re-entries and bots may enter until this level ends.', 'All participants may enter or re-enter until this level ends.')

    # FIVE-O owners with an existing quick-play offer can still cancel it.
    # Only a verified operator with the original host grant can fund a new one.
    one('if(!canOpen||offer||underway)return null;', 'if(!canOpen||!isGodUser({uid})||offer||underway)return null;')
    one('if(offer||!entries.includes(extra.stake)||ownerLimit<extra.stake)return;', 'if(!isGodUser({uid})||offer||!entries.includes(extra.stake)||ownerLimit<extra.stake)return;')

    # Keep informed participation disclosures and identify no-stakes exhibitions.
    one("This live bot match uses no chips. Most columns won takes the match. One bot rotates after each match.",
        "This computer-controlled exhibition uses no chips. Most columns won takes the match. One seat rotates after each match.")
    one("?'Winner':'Finished'):'Bot')", "?'Winner':'Finished'):'Exhibition')")
    one("exhibition?h('b',null,'Bot match')", "exhibition?h('b',null,'Exhibition')")
    one('Watch live bot match · No entry fee', 'Watch computer-controlled exhibition · No entry fee')
    one('Live bot match · No chips', 'Computer play · No chips')
    one("t.exhibition?'Bot match · No chips':Number", "t.exhibition?(publicOnly?'Computer play · No chips':'Bot match · No chips'):Number")
    one("live&&t.bots===n&&n>0&&!showBreakdown?'LIVE · Auto':label", "label")
    return source

