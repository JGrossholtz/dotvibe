---
schema_version: 1
id: DV-227
title: Resume the right agent with only new input
kind: task
type: feature
parent: DV-039
depends_on:
- DV-226
- DV-222
- DV-212
target_version: VER-001
priority: P0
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
  work_branch: dotvibe/DV-227
  pull_request: null
specs:
- SPEC-CHAT-001
- SPEC-DV-001
requirements:
- REQ-CHAT-003
- REQ-CHAT-004
- DV-TKT-07
tests:
- AT-04
- MT-CHAT-003
- MT-CHAT-004
deliverable: 'Reproducible evidence: Question IDs, cursor range, redacted input shape and continuation count.'
agentic_tests:
- AG-227
spec_revisions:
  SPEC-CHAT-001: 1
  SPEC-DV-001: 5
execution: implement
---

# Resume the right agent with only new input

With a real runner, complete three exchanges. Submit an answer twice, send a stale reply and add a note during inference. Inspect the next turn.

## Acceptance criteria

One continuation per accepted answer. No model calls while waiting. The next payload includes the relevant note once and omits previously acknowledged history.

## Evidence to retain

Question IDs, cursor range, redacted input shape and continuation count.
