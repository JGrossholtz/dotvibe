---
schema_version: 1
id: DV-013
title: Plan test campaigns by configuration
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-013
tests:
- MT-ROAD-013
deliverable: Versioned test campaign and coverage grid
children:
- DV-272
- DV-273
agentic_tests:
- AG-272
- AG-273
spec_revisions:
  SPEC-ROAD-001: 2
execution: track
---

# Plan test campaigns by configuration

Freeze a test set, its revisions and the required environments for a candidate. Track regression runs separately from first-time checks.

## Acceptance criteria

Pass on board A with board B still untested. Keep the candidate pending until all required configurations have current results.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
