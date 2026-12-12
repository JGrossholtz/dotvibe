# Integration acceptance tests · 0.3

These scenarios describe the target product. Automate the unit tests labeled `UT` and run the `MT` acceptance tests manually. File consistency checks do not replace these tests.

| ID | Requirements | Steps and expected results |
|---|---|---|
| MT-DOC-001 | REQ-DOC-001, REQ-DOC-002 | Find a requirement, move its spec to another parent, and reopen the original logical URL. Confirm the ID and history remain intact. Creating a cycle fails and shows the path. |
| MT-DOC-002 | REQ-DOC-003, REQ-DOC-004 | Link the same commit from two child specs. The parent counts one commit with descendants included and zero with direct links only. Concurrent proposals changing the same rule trigger a conflict before publication. |
| UT-TRC-001 | REQ-TRC-001, REQ-TRC-002 | Import the commit referencing two specs and two tickets. All four records open the same commit and reverse links stay distinct. Importing it again creates no duplicates. |
| MT-TRC-002 | REQ-TRC-003 | Squash a PR in External Git mode. Each ticket links to the integrated revision and its origins without rewriting the source repository's commits. |
| MT-TRC-003 | REQ-TRC-004, REQ-TRC-005 | Read the procedure and result. Change the contract revision, then the candidate revision. The earlier evidence remains in history but cannot validate the new candidate. Flag requirements without tests. |
| MT-ARC-001 | REQ-ARC-001, REQ-ARC-002, REQ-ARC-003 | From the system map, open the daemon and select IF-04 using the keyboard. Check the initiator, recipient, format, errors, timeouts, version, and navigation to both requirements. Return to the top level. |
| MT-ARC-002 | REQ-ARC-004, REQ-ARC-005 | Remove an endpoint and a block description. The report links to both errors. An agent proposes a diff. Rejecting it leaves the model unchanged. |
| MT-PLAN-001 | REQ-PLAN-001, REQ-PLAN-002, REQ-PLAN-003, REQ-PLAN-004 | Propose a ticket breakdown from the spec. Reject a cycle and approve the corrected plan twice. Only one family of tickets exists and preserves the discussion and target versions. |
| MT-PLAN-002 | REQ-PLAN-005, REQ-PLAN-006 | Start a bug and a feature in parallel. Verify distinct workflows and worktrees. A dependent ticket waits until the target branch contains both integrated commits. |
| MT-REL-001 | REQ-REL-001, REQ-REL-002 | Create versions 2.1 and 2.2. Move an epic's child between them. Check the new target, reason, prerequisite warning, and unchanged PR base. |
| MT-REL-002 | REQ-REL-003, REQ-REL-004 | Block publication of an incomplete candidate. Freeze both revisions after validation. Defer a ticket and compare versions. The published manifest stays unchanged. |
| UT-EVT-001 | REQ-EVT-001, REQ-EVT-002 | Simulate a one-time event and a recurrence with four tickets. Only one is eligible. The others target another version, have a blocker, or arrived too late. Only the eligible ticket advances to review, without deployment. |
| UT-EVT-002 | REQ-EVT-004 | In Europe/Paris, simulate March 28 and October 31, 2027, at 2:30 AM. The recurring rule produces zero and one occurrence, respectively. Exercise all three recovery policies. |
| MT-EVT-003 | REQ-EVT-003, REQ-EVT-001 | Preview a manual trigger, then change the selection. Reject the old confirmation. An unauthorized request changes nothing. A valid command records the initiator and individual denials. |
| MT-EVT-004 | REQ-EVT-004, REQ-EVT-005 | Simulate a crash after a queue write, a double-click, and redelivery. Each visit advances once. Reject an undesignated worker. Require reconciliation when the external outcome is uncertain. |
| MT-ART-001 | REQ-ART-001, REQ-ART-002 | Fail a test with a PNG, a video, and a log. After collection and worktree removal, retrieve all three by ID. Verify Git tracks no new binaries. Warn about an already tracked file. |
| MT-ART-002 | REQ-ART-003, REQ-ART-006 | Seek to 12 seconds in a video, comment there, and link the decision to the digest. An authorized agent can read the report. Deny a different project. Distinguish an offline remote worker from an expired file. |
| MT-ART-003 | REQ-ART-004, REQ-ART-005 | Use a simulated clock. Warn 48 hours before expiration, extend one file, and advance beyond each deadline. Verify immediate access denial, derivative cleanup, prior decision history, and a blocked new review when required evidence has expired. |
| MT-ART-004 | REQ-ART-001, REQ-ART-005, REQ-ART-006 | Shut down before expiration and restart afterward. Verify cleanup. Simulate a full quota, a corrupt file, and a deletion error. Check diagnostics, denied reads, and recovery without losing valid evidence. |
