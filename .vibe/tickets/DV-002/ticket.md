---
schema_version: 1
id: DV-002
title: Rank work across releases
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-001
priority: P1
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
- SPEC-REL-001
- SPEC-BLG-001
- SPEC-DV-001
- SPEC-ROAD-001
requirements:
- REQ-REL-001
- REQ-REL-002
- REQ-BLG-001
- REQ-BLG-002
- DV-TKT-05
- REQ-BLG-003
- REQ-BLG-004
- REQ-BLG-005
- REQ-BLG-006
- REQ-ROAD-002
tests:
- MT-BLG-001
- MT-BLG-002
- MT-BLG-003
- MT-BLG-004
- MT-BLG-005
- MT-BLG-006
- MT-REL-001
- MT-ROAD-002
- MT-TKT-005
deliverable: Ranked backlog with Immediate and My tickets
children:
- DV-231
- DV-232
agentic_tests:
- AG-231
- AG-232
spec_revisions:
  SPEC-REL-001: 2
  SPEC-BLG-001: 3
  SPEC-DV-001: 5
  SPEC-ROAD-001: 2
execution: track
---

# Rank work across releases

Order release groups and tickets manually, promote urgent work, and explain which eligible ticket is next. Keep personal filters independent of the shared order.

## Acceptance criteria

Move a P2 ahead of a P1. Mark a blocked task Immediate. See its blocker and the next eligible task. Clear urgency and recover its previous position.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
