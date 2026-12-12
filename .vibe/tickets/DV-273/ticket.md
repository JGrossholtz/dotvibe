---
schema_version: 1
id: DV-273
title: Track configuration reruns and coverage
kind: task
type: feature
parent: DV-013
depends_on:
- DV-272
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-013
tests:
- MT-ROAD-013
deliverable: 'Reproducible evidence: Per-board attempt list, status and coverage denominator.'
agentic_tests:
- AG-273
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Track configuration reruns and coverage

Record a failure then a pass on A, leaving B untested. Run B against a different revision first.

## Acceptance criteria

Both A attempts remain visible. B is uncovered for this candidate until a current result exists. No double-counting occurs.

## Evidence to retain

Per-board attempt list, status and coverage denominator.
