# Acceptance tests for the backlog and manual prototypes

These scenarios cover the target product. The standalone demo guide describes checks for the demo separately.

| ID | Requirements | Steps and expected results |
|---|---|---|
| MT-BLG-001 | REQ-BLG-001, REQ-BLG-005 | Reorder versions and move a P2 ahead of a P1. Reopen and sync. A second machine sees both rankings. Concurrent edits cannot overwrite them silently. |
| MT-BLG-002 | REQ-BLG-002 | Move a ticket to 2.2 and then to Unscheduled. Keep the PR base unchanged. Flag a conflicting dependency. Previously published release contents stay frozen. |
| MT-BLG-003 | REQ-BLG-003, REQ-BLG-006 | Mark blocked DV-057 and ready DV-054 as Immediate, in that order. DV-054 is next for an eligible worker. DV-057 still waits for DV-051. Active work continues. |
| MT-BLG-004 | REQ-BLG-001, REQ-BLG-003 | Restore regular priority on both tickets. Each returns to its saved rank and original priority. If the target version changed during the override, use its rank in the new group. |
| MT-BLG-005 | REQ-BLG-004, REQ-BLG-005 | Apply My tickets as Julien to version 2.1. Expect DV-051 and DV-053 only. Add a shared assignment and a prototype without a PR and verify both appear. Exclude tickets Julien merely created, unassigned work, and other versions. Clear filters to see the full order. |
| MT-BLG-006 | REQ-BLG-004 | Switch identities, disconnect the network, and remove the local identity mapping. Flag stale data and prompt for an identity. Never infer it from the latest commit author. |
| MT-PROTO-001 | REQ-PROTO-001, REQ-PROTO-002 | Create a prototype without an approved spec or target version. Obtain an ID, then use Open folder to obtain a branch and absolute path. Reopen it. No duplicates, PRs, or changes to the main working directory appear. |
| MT-PROTO-002 | REQ-PROTO-002, REQ-PROTO-003 | Edit a file, reopen the folder in a terminal, and start an agent manually. The diff stays linked to the same ticket. No other agent starts in that folder. |
| MT-PROTO-003 | REQ-PROTO-003, REQ-PROTO-004 | Record findings, propose a requirement, and abandon the code. The proposal stays accessible, the approved document stays unchanged, and the experiment does not count as shipped. |
| MT-PROTO-004 | REQ-PROTO-005, REQ-PROTO-006 | Abandon a prototype with modified and untracked files. Preserve the history and access to the work. Skip automatic cleanup. Reopen the same ticket ID. |
| MT-PROTO-005 | REQ-PROTO-005, REQ-PROTO-006 | Review a candidate, then move the target or HEAD. Reject integration based on the stale decision without losing work. Run all required checks on the revised candidate. |
| MT-PROTO-006 | REQ-PROTO-001, REQ-PROTO-006 | Switch an existing bug to the prototype workflow, then resume its original workflow. Preserve type, ID, conversation, links, and work. Avoid duplicate runs and PRs. |
