# Context and expert acceptance tests

These are proposed product tests. The packaged checks exercise only the local policy and project records.

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-WTC-001 | REQ-WTC-001 | Visit dev and fix for a single ticket. Confirm one logical context. Start a sibling with the same profile. Its writable context is distinct and shares only approved parent facts. |
| MT-WTC-002 | REQ-WTC-002 | Register two worktrees at the same SHA. Start a fix on the first. Only the matching native session may resume. A second writer is refused. Inspect Git for leaked handles and paths. |
| MT-WTC-003 | REQ-WTC-003 | Move a registered checkout, then remove and recreate it at the same location. Only a verified move may retain its identity. Recreate and switch workers. Recover from the checkpoint or pause on missing local edits. |
| MT-EXP-001 | REQ-EXP-001 | Find the Git specialist through both BLK-GIT and BLK-RUN. Add another expert with the same skill and verify both match without sharing a conversation. |
| MT-EXP-002 | REQ-EXP-002, REQ-EXP-003 | Ask from DV-035 with a local diff missing from the base commit. Confirm the answer identifies the diff revision or explicitly limits its advice. Verify read-only access, attribution, timeout handling, and refusal of nested requests. |
| MT-EXP-003 | REQ-EXP-004 | Repeat a difficult question across tickets. Reject a suggested expert and confirm nothing activates. Approve a knowledge note, then change its source contract. A new reader sees a stale marker. |
| MT-EXP-004 | REQ-EXP-005 | Use two workers and different runners. Deny a private snapshot transfer, then allow a committed revision. Return only permitted facts. Replaying a request cannot duplicate a reply or expose the source session. |
