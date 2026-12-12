---
schema_version: 1
id: DV-015
title: Export a release evidence package
kind: task
type: feature
parent: null
depends_on:
- DV-274
- DV-275
- DV-272
- DV-273
- DV-264
- DV-265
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
- REQ-ROAD-015
tests:
- MT-ROAD-015
deliverable: Readable release report and machine-readable manifest
agentic_tests:
- AG-015
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Export a release evidence package

Export selected revisions, tests by environment, accepted defects, sign-offs and artifact availability. Identify expired and missing evidence separately.

## Acceptance criteria

Generate a report for a candidate with one waiver, one expired video and one missing file. Find all three, including who recorded the waiver and why.
