# Club Casino preview

Preview only. Rebuild from the exact published v462 Pages artifact, not the repository root. Never publish if a newer version is live. Verify the private server deployment and authorization checks BEFORE deploying this client. Preview CI does not publish.

Every club is eligible. ReferenceLobbyHeader makes a single status request for the selected source club and current account, with no lobby polling. The button and menu stay hidden until the server confirms access. The approved owner can opt in that club only. Switching clubs or accounts invalidates old status and activation callbacks.

Only the source club ID travels in Casino links. The server verifies approved membership and routes shared union tables; the browser never chooses a union or overrides the source club for a seat. Balances and results remain separate by source club, even in a union. The English acknowledgement is once per account. Casino chips never transfer to or from the main wallet.
