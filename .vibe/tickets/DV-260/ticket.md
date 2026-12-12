---
schema_version: 1
id: DV-260
title: Select tickets for dated and recurring events
kind: task
type: feature
parent: DV-102
depends_on:
- DV-224
- DV-274
- DV-275
target_version: VER-003
priority: P2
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
- SPEC-EVT-001
- SPEC-DV-001
requirements:
- REQ-EVT-001
- REQ-EVT-002
- DV-FLOW-02
tests:
- AT-06
- UT-EVT-001
- MT-EVT-003
- MT-LOT-042
deliverable: 'Reproducible evidence: Rule, instant, selected IDs and exclusion reasons.'
agentic_tests:
- AG-260
spec_revisions:
  SPEC-EVT-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Select tickets for dated and recurring events

Create a one-time event and a recurrence. Include one eligible card, one blocked, one late and one targeting another version.

## Acceptance criteria

Only the eligible visit advances. The other three show distinct reasons. A repeated rule waits for the next eligible occurrence.

## Evidence to retain

Rule, instant, selected IDs and exclusion reasons.
