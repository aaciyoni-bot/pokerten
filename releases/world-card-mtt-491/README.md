# WORLD card games and tournaments – staged, not published

The client patch deliberately checks server-advertised worldFeatures before requesting new card pools or tournament listings. It reuses the existing WORLD browser/Android app, chip wallet, table lobby, favorites and seat-count indicators.

- The patch and mock QA target the exact successfully published web 490 / Android 0.478.29 artifact.
- The old server stays on the existing display and never receives unsupported requests.
- The new contract uses pkWorld: lobby(cardVersion:1), existing join/leave/table, mttList, and mtt(eventKey). Server responses are authoritative.
- This branch has a checks-only workflow and no deployment authority. Do not merge or publish until the current live server source is reconciled and integration/emulator tests pass.
- Staged UI is tested against synthetic data only. This does not establish live server compatibility.

Suggested default tiers (user did not specify values): four Durak variants at 100, 500, 1,000 and 5,000 WORLD chips per hand, five OFC point values 1, 5, 10, 25, 100; NLH and Omaha 4 tournaments at entries 100 and 1,000 and existing freeroll. Tournament prizes use virtual WORLD chips, not transferable funds.
