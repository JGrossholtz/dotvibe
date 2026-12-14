---
schema_version: 1
id: DV-301
title: Move author stages into existing agent sessions
kind: task
type: feature
parent: null
depends_on:
- DV-300
target_version: VER-001
priority: P0
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-301
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
- SPEC-CTX-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
requirements:
- DV-AGT-01
- DV-NFR-04
- REQ-AGP-002
- REQ-CTX-003
tests:
- AT-07
- AT-11
- MT-AGP-002
- MT-CTX-003
deliverable: Drag Test definition into the existing Technical designer session and continue its conversation
  on a new ticket.
agentic_tests:
- AG-301
execution: implement
---

# Move author stages into existing agent sessions

Drag Test definition into the existing Technical designer session and continue its conversation on a new ticket.

The owner explicitly authorizes shared author contexts, including test definition. Independent review and the developer's human validation context remain required.

## Acceptance criteria

Direct manipulation persists after reload, without a destination dropdown. Matching author stages reuse the verified conversation. A separate session remains separate.

## Functional check

- Drag Test definition into the Technical designer's existing session, then reopen Agents and verify membership and the absence of the Move stage menu.
- Repeat with a separate session using the keyboard. Verify both transitions on fresh tickets with a scripted transport, including the actual resume flag, unchanged prompts and the independent review boundary.

Retain evidence as specified by [AG-301](../../tests/agentic/AG-301.yaml).
