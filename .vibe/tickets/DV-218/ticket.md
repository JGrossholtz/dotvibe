---
schema_version: 1
id: DV-218
title: Simulate retries, returns and abandonment
kind: task
type: feature
parent: DV-029
depends_on:
- DV-217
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
  work_branch: dotvibe/DV-218
  pull_request: null
specs:
- SPEC-UI-001
- SPEC-DV-001
requirements:
- REQ-GRAPH-003
- REQ-GRAPH-004
- REQ-GRAPH-005
- DV-FLOW-05
tests:
- AT-06
- MT-GRAPH-003
- MT-GRAPH-004
- MT-GRAPH-005
deliverable: 'Reproducible evidence: Visited stages, diagnostics and unchanged execution count.'
agentic_tests:
- AG-218
spec_revisions:
  SPEC-UI-001: 5
  SPEC-DV-001: 5
execution: implement
---

# Simulate retries, returns and abandonment

Create a bounded Test to Fix loop plus an abandonment exit. Simulate both, delete the only exit and validate again.

## Acceptance criteria

Simulation stops at the limit or terminal state without starting a runner. A closed loop is rejected and undo restores the valid topology.

## Evidence to retain

Visited stages, diagnostics and unchanged execution count.
