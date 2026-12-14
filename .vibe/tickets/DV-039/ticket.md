---
schema_version: 1
id: DV-039
title: Clarify a spec inside the ticket
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-001
priority: P0
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-CHAT-001
- SPEC-DV-001
requirements:
- REQ-CHAT-001
- REQ-CHAT-002
- DV-TKT-07
- REQ-CHAT-003
- REQ-CHAT-004
- REQ-CHAT-005
- DV-TKT-04
- DV-AGT-02
- DV-WRK-02
tests:
- AT-04
- MT-CHAT-001
- MT-CHAT-002
- MT-CHAT-003
- MT-CHAT-004
- MT-CHAT-005
- MT-CHAT-006
deliverable: A live ticket thread, a resumable question loop and a draft for human review
children:
- DV-226
- DV-227
- DV-228
- DV-278
- DV-292
agentic_tests:
- AG-226
- AG-227
- AG-228
- AG-278
- AG-292
spec_revisions:
  SPEC-CHAT-001: 1
  SPEC-DV-001: 5
execution: track
---

# Clarify a spec inside the ticket

Let the spec agent clarify a request in short turns. Keep the card in Spec until the user explicitly approves the proposed criteria.

## Acceptance criteria

Use a real configured agent and open the same ticket twice. A scripted preview cannot pass R1. Reply in one viewer, observe the other, inspect the incremental input and correct a prior answer. Test duplicate retries, session loss and a restart while waiting. A note alone triggers no agent run.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
