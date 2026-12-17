# POKERTEN card rooms: staged redesign
- WORLD Durak and OFC share the established club sapphire/leather rail, native card renderer, avatar service and brand.
- Durak separates opponent hands, stock/trump, attacking and defending cards, own hand, and action dock.
- OFC uses individually accessible 3/5/5 placement slots, a staged-card reset and confirm count; all moves remain versioned server calls.
- WORLD ready is attempted once per seat and server snapshot; a manual retry remains available. A ready player alone is not sufficient to start: the missing pkWorld server implementation must fill eligible computer seats and commence the hand. No wallets, balances or hidden cards are modified in the client.
- Existing club Durak/OFC interfaces receive the same palette and visual accents without changing their engine.
- No publication until the most recent production artifact is available, real backend can be verified, and the production guard checks both web and OTA. The staging workflow uses the prior verified 492 artifact for layout and action-contract tests, not as a production deployment.
