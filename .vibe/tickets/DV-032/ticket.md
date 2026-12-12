---
schema_version: 1
id: DV-032
title: Gate a release on the right evidence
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
- SPEC-REL-001
- SPEC-EVT-001
- SPEC-SELF-001
requirements:
- REQ-REL-003
- REQ-EVT-001
- REQ-REL-004
- REQ-EVT-005
- REQ-SELF-003
tests:
- MT-REL-002
- UT-EVT-001
- MT-EVT-003
- MT-EVT-004
- MT-LOT-002
- MT-LOT-003
- MT-LOT-004
- MT-SELF-003
deliverable: Event configuration, release candidate checks and self-use record
children:
- DV-264
- DV-265
agentic_tests:
- AG-264
- AG-265
spec_revisions:
  SPEC-REL-001: 2
  SPEC-EVT-001: 2
  SPEC-SELF-001: 2
execution: track
---

# Gate a release on the right evidence

Support dated, recurring and manual events, explicit approval and an immutable release manifest. Check the release-specific demonstration before publication.

## Acceptance criteria

Trigger twice. Admit an eligible visit once. Reject stale approvals, missing demonstrations and incomplete evidence. No automatic deployment follows publication.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
