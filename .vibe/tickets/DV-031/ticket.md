---
schema_version: 1
id: DV-031
title: Trace a change to its tests and artifacts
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
- SPEC-TRC-001
- SPEC-DV-001
- SPEC-ART-001
requirements:
- REQ-TRC-001
- REQ-TRC-002
- REQ-TRC-003
- REQ-TRC-004
- REQ-TRC-005
- DV-SDD-02
- REQ-ART-001
- REQ-ART-002
- REQ-ART-003
- REQ-ART-004
- REQ-ART-005
- DV-FLOW-05
tests:
- AT-05
- AT-06
- UT-TRC-001
- MT-TRC-002
- MT-TRC-003
- MT-ART-001
- MT-ART-002
- MT-ART-003
- MT-ART-004
deliverable: Trace index, readable test records and local evidence retention
children:
- DV-237
- DV-238
- DV-239
- DV-240
- DV-241
- DV-250
agentic_tests:
- AG-237
- AG-238
- AG-239
- AG-240
- AG-241
- AG-250
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
  SPEC-ART-001: 2
execution: track
---

# Trace a change to its tests and artifacts

Connect a commit to multiple tickets and specs. Keep short-lived evidence outside Git, including failures and manual reviews.

## Acceptance criteria

Navigate both ways from a commit. Inspect a test at its tested revision. Simulate expiration and verify the verdict remains readable and a new review requires valid evidence.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
