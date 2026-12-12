---
schema_version: 1
id: DV-009
title: Limit work in progress
kind: task
type: feature
parent: null
depends_on:
- DV-221
- DV-222
- DV-223
- DV-224
- DV-225
- DV-245
- DV-253
- DV-254
- DV-255
target_version: VER-002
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-009
tests:
- MT-ROAD-009
deliverable: Column limits and reasons for delayed starts
agentic_tests:
- AG-009
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Limit work in progress

Set limits for each column. Pause new starts when downstream reviews accumulate and allow work that clears an existing blockage.

## Acceptance criteria

Fill eight review slots. Defer a ninth start, allow a correction and restore eligibility once capacity returns.
