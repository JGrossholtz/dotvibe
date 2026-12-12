---
schema_version: 1
id: DV-102
title: Trigger work on an event
kind: epic
type: feature
parent: null
depends_on: []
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
- REQ-EVT-003
- DV-FLOW-03
- REQ-EVT-004
- REQ-EVT-005
tests:
- AT-06
- UT-EVT-001
- UT-EVT-002
- MT-EVT-003
- MT-EVT-004
- MT-LOT-042
deliverable: Event step with manual, dated and recurring triggers
children:
- DV-260
- DV-261
- DV-262
- DV-263
agentic_tests:
- AG-260
- AG-261
- AG-262
- AG-263
spec_revisions:
  SPEC-EVT-001: 2
  SPEC-DV-001: 5
execution: track
---

# Trigger work on an event

Configure a time zone, eligible tickets, catch-up behavior and an occurrence ID. Keep human approval effective across scheduled deployment steps.

## Acceptance criteria

Deliver one occurrence twice. Observe one eligible action. Miss a scheduled date, recover according to policy and prevent an unapproved deployment.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
