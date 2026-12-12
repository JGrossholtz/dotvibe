---
schema_version: 1
id: DV-222
title: Run and cancel a local Codex turn
kind: task
type: feature
parent: DV-030
depends_on:
- DV-221
target_version: VER-001
priority: P1
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-222
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-AGT-01
- DV-AGT-02
- DV-UI-03
tests:
- AT-07
- AT-12
deliverable: 'Reproducible evidence: Adapter version, event sequence and exit status.'
agentic_tests:
- AG-222
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Run and cancel a local Codex turn

Use an authorized Codex test profile. Run a read-only request, observe events, cancel a second turn and feed a malformed completion through a test adapter.

## Acceptance criteria

Exactly the approved model runs. Events identify the ticket. Cancellation releases the slot. Invalid output cannot advance the card.

## Evidence to retain

Adapter version, event sequence and exit status.
