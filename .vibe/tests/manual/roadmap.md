# Acceptance checks for the planning proposals

Product tests are pending. Use the ticket’s target release and current requirement revision.

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-ROAD-001 | REQ-ROAD-001 | Submit the same issue twice. Link both reports, ask a follow-up question and accept one ticket. Exactly one task can start. |
| MT-ROAD-002 | REQ-ROAD-002 | Move a P2 ahead of a P1. Mark a blocked task Immediate. See its blocker and the next eligible task. Clear urgency and recover its previous position. |
| MT-ROAD-003 | REQ-ROAD-003 | Answer one blocking question from the inbox. Only the matching visit resumes and the resolved question disappears after synchronization. |
| MT-ROAD-004 | REQ-ROAD-004 | Enter an incomplete bug. Block development until the affected version, hardware and reproduction steps are supplied or an exception is recorded. |
| MT-ROAD-005 | REQ-ROAD-005 | Revoke a reviewer’s grant. Reject a subsequent approval and an agent claiming the same identity. Preserve earlier decisions and require fresh approval after a relevant change. |
| MT-ROAD-006 | REQ-ROAD-006 | Move ten tickets to a later release while two have stale revisions. Apply eight changes and show the two conflicts without overwriting them. |
| MT-ROAD-007 | REQ-ROAD-007 | Close a duplicate without a PR, reopen it and merge a fix. The ticket retains the first resolution, and no release is marked shipped. |
| MT-ROAD-008 | REQ-ROAD-008 | Change an API used by two blocks. Display the producer and consumer contacts, show a backup and record the selected reviewer. |
| MT-ROAD-009 | REQ-ROAD-009 | Fill eight review slots. Defer a ninth start, allow a correction and restore eligibility once capacity returns. |
| MT-ROAD-010 | REQ-ROAD-010 | Send a task back to development twice. Verify the two returns, separate machine and human waits and count a single delivery. |
| MT-ROAD-011 | REQ-ROAD-011 | Start with twelve tickets, move two out and add three. Show ten retained, two deferred and three added, with changed requirements highlighted. |
| MT-ROAD-012 | REQ-ROAD-012 | Plan six two-hour board tests with one eight-hour bench window. Show a four-hour shortfall even with idle agent capacity. |
| MT-ROAD-013 | REQ-ROAD-013 | Pass on board A with board B still untested. Keep the candidate pending until all required configurations have current results. |
| MT-ROAD-014 | REQ-ROAD-014 | Link two failures to one bug. Expire the video. Both verdicts and the reproduction procedure remain readable after deletion. |
| MT-ROAD-015 | REQ-ROAD-015 | Generate a report for a candidate with one waiver, one expired video and one missing file. Find all three, including who recorded the waiver and why. |
| MT-ROAD-016 | REQ-ROAD-016 | Receive a single notification for a review request. Resolve it on another worker. Verify the next digest excludes that request. |
| MT-ROAD-017 | REQ-ROAD-017 | Import the same issue twice, change its assignee, then close it remotely. Verify a single linked ticket, the intended assignee and no automatic publication. |
| MT-ROAD-018 | REQ-ROAD-018 | Carry unfinished work into a second cycle without changing its release. Find the same release across three cycles. |
| MT-ROAD-019 | REQ-ROAD-019 | Delay a prerequisite past a milestone. Show the risk and affected tickets without changing committed dates. |
| MT-ROAD-020 | REQ-ROAD-020 | Run two agents in parallel for one hour. Show two agent-hours, one elapsed hour and an unknown cost for an unallocated subscription. |
| MT-ROAD-021 | REQ-ROAD-021 | Publish a release before the planned impact review. Keep the outcome unmeasured until an observation is recorded. |
| MT-ROAD-022 | REQ-ROAD-022 | Mark firmware and mobile ready but leave the backend blocked. Keep the overall milestone blocked and show the missing dependency. |
| MT-ROAD-023 | REQ-ROAD-023 | Record a possible bench outage and a fallback plan. When the outage occurs, link the incident and retain the initial assessment. |
| MT-ROAD-024 | REQ-ROAD-024 | Link three reports to a single defect. Open each source when authorized and verify that no customer message was copied to Git. |
