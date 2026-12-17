# POKERTEN · FIVE-O

The client integration adds a separate two-seat game to the existing WORLD and club game selectors. It uses the installed poker card renderer, table rail, avatars, chip stacks and sound controls. Each player builds five hands, one card in each column per row. Lobby options combine classic or two wild jokers, last or third and last cards hidden, and one game or best of three.

## Release integration

Run `python3 releases/five-o/patch.py /path/to/assembled/index.html /path/to/output/index.html` once per assembled client. The assembler checks each placement before writing. Use the same current production base as the rest of the release, with the assets and native manifest for that build. The repository's historical root HTML lacks the required dependencies. The client check workflow pins the published 496 web and Android update packages as compatibility fixtures.

The release changes only the assembled HTML. Ship neither the review fixtures nor the offline game engine with it. The client calls the authenticated `fiveO` function through the shared POKERTEN session. Install and validate the matching private service, reservation checks and timeout worker before making the game visible. No publish or deployment job is included here.

## Testing

Run `node --test releases/five-o/rules.test.cjs` for deterministic rule and privacy tests. Production dealing, hidden cards, moves, settlement, and voting run on the server. Keep the test engine in sync with the private module when changing the rules.

The client verification workflow uses synthetic identities and local data. It exercises carousel navigation, buy-ins, placement, hidden rows, return to table, reveal, series continuation and accepted rematches. Browser tests cover portrait and landscape, desktop, the web assets from the Android update and a self-contained practice file. No personal account, live chips or Firebase connection is required. This does not replace an on-device smoke test of a signed release.

## Game selector and GOD MODE

Both selectors put FIVE-O between Chinese Poker and Durak. The local WebP is embedded in the assembled client and shared with the table title. The preview also offers access to example clubs through MY CLUBS.

GOD MODE starts off. Only a verified viewer with the existing short-lived access grant sees the control. The separate fiveOAdmin callable verifies authorization at every refresh. The observer may inspect a match between two other players and see dealt cards, the current draw and scores. Observation never takes a seat. The player's own table uses normal card privacy. The preview supplies simulated identities and an unrelated demonstration table. Keep this fixture out of release builds.
