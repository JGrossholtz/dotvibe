---
schema_version: 1
id: DV-232
title: Filter personal work and honor Immediate safely
kind: task
type: feature
parent: DV-002
depends_on:
- DV-231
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
  work_branch: dotvibe/DV-232
  pull_request: null
specs:
- SPEC-BLG-001
- SPEC-ROAD-001
- SPEC-DV-001
requirements:
- REQ-BLG-003
- REQ-BLG-004
- REQ-BLG-005
- REQ-BLG-006
- REQ-ROAD-002
- DV-TKT-05
tests:
- MT-BLG-001
- MT-BLG-003
- MT-BLG-004
- MT-BLG-005
- MT-BLG-006
- MT-ROAD-002
- MT-TKT-005
deliverable: 'Reproducible evidence: Before and after order, blocker and assigned IDs.'
agentic_tests:
- AG-232
spec_revisions:
  SPEC-BLG-001: 3
  SPEC-ROAD-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Filter personal work and honor Immediate safely

Rank P2 above P1. Mark a blocked card Immediate, switch to My tickets, remove urgency and edit a stale rank from another view.

## Acceptance criteria

The blocked card never starts. The old order returns. Personal filtering changes no assignment or shared order. A stale write reports a conflict.

## Evidence to retain

Before and after order, blocker and assigned IDs.
