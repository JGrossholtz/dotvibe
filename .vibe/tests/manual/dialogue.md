# Ticket dialogue acceptance

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-CHAT-001 | REQ-CHAT-001 | Enter Spec, exchange three questions and answers, and add an ordinary comment. Preserve one visit and three answer links. The comment alone creates no run. |
| MT-CHAT-002 | REQ-CHAT-002 | Disable Git transport. Open two local viewers. Send 100 small updates under normal load, log receipt and render timestamps and report local p95 separately from inference and Git time. Disconnect and reconnect one viewer. Recover every message exactly once. |
| MT-CHAT-003 | REQ-CHAT-003 | Retry an answer after losing its acknowledgment. Race a second response, then send a stale visit ID. One turn is scheduled and conflicts are visible. Restart during the wait and check that no model calls occur while idle. |
| MT-CHAT-004 | REQ-CHAT-004 | Inspect the resumed payload. It contains only the new reply and pertinent intervening events. Expire the native handle. Verify the replacement uses the correct checkpoint and stable context ID. |
| MT-CHAT-005 | REQ-CHAT-005 | Correct an answer after receiving a proposal. Keep the prior answer, show the updated criteria and invalidate the old decision. Verify that clarification alone never advances to development. |
| MT-CHAT-006 | REQ-CHAT-001, REQ-CHAT-003, REQ-CHAT-005, DV-TKT-04, DV-TKT-07, DV-AGT-02, DV-WRK-02 | In a disposable project, open a long backlog feature. Select Start specification, inspect one isolated branch and decline the agent. Reopen, verify the pinned agent, model, requirements and editable default of 10 turns. Refuse a stale review, then set the authorized limit before confirming a current review with a real provider. Check the same ticket in a second viewer. Answer a question if present. Verify the turn limit, separate approval and a useful explanation on an unconfigured worker. |
