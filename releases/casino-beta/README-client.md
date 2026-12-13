# Club Casino preview

Preview only. Rebuild from the exact published v462 Pages artifact, not the repository root. Never publish if a newer version is live. Verify the private server deployment and authorization checks BEFORE deploying this client. Preview CI does not publish.

Every club is eligible. ReferenceLobbyHeader makes a single status request for the selected source club and current account, with no lobby polling. The button and menu stay hidden until the server confirms access. The approved owner can opt in that club only. Switching clubs or accounts invalidates old status and activation callbacks.

Only the source club ID travels in Casino links. The server verifies approved membership and routes shared union tables; the browser never chooses a union or overrides the source club for a seat. Balances and results remain separate by source club, even in a union. The English acknowledgement is once per account. Casino chips never transfer to or from the main wallet.

## Owner accounting (preview)
In Summary or Player totals choose **Load Casino**. A separate CASINO column expands to show each game, hands and net for the source club. The full player report also includes Casino-only players. Load all pages before exporting; incomplete Casino pages cannot be exported. The owner can also open Casino → Club report → Player results → player for stake and payout by game. The existing player account view shows the separate game breakdown after loading the report. Only the owner can retrieve the ledger. There is no background report subscription.

The Casino book is cumulative since tracking started, not bounded by poker cycle dates. It does not change settlement, agent payments, percentages, balances or rake. Agent-filtered tables only annotate the players already in that table. Use the unfiltered club view for the complete Casino ledger.

History & export → Download Excel includes a separate **Casino games** worksheet with one row per player ID and game. If a player has poker activity under multiple agents, the combined By agent sheet refers back to Players rather than repeating their lifetime net. Single-sheet filtered exports never include the club-wide worksheet.
