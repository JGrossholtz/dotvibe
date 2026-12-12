---
schema_version: 1
id: DV-014
title: Turn a failed test into a defect
kind: task
type: feature
parent: null
depends_on:
- DV-272
- DV-273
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
- REQ-ROAD-014
tests:
- MT-ROAD-014
deliverable: Defect links from test results with retained history
agentic_tests:
- AG-014
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Turn a failed test into a defect

Create or link a bug from a failed result. Keep the original run, evidence metadata and later proof of the fix.

## Acceptance criteria

Link two failures to one bug. Expire the video. Both verdicts and the reproduction procedure remain readable after deletion.
