# Ticket dialogue acceptance

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-CHAT-001 | REQ-CHAT-001 | Enter Spec, exchange three questions and answers, and add an ordinary comment. Preserve one visit and three answer links. The comment alone creates no run. |
| MT-CHAT-002 | REQ-CHAT-002 | Disable Git transport. Open two local viewers. Send 100 small updates under normal load, log receipt and render timestamps and report local p95 separately from inference and Git time. Disconnect and reconnect one viewer. Recover every message exactly once. |
| MT-CHAT-003 | REQ-CHAT-003 | Retry an answer after losing its acknowledgment. Race a second response, then send a stale visit ID. One turn is scheduled and conflicts are visible. Restart during the wait and check that no model calls occur while idle. |
| MT-CHAT-004 | REQ-CHAT-004 | Inspect the resumed payload. It contains only the new reply and pertinent intervening events. Expire the native handle. Verify the replacement uses the correct checkpoint and stable context ID. |
| MT-CHAT-005 | REQ-CHAT-005 | Correct an answer after receiving a proposal. Keep the prior answer, show the updated criteria and invalidate the old decision. Verify that clarification alone never advances to development. |
