---
schema_version: 1
id: DV-007
title: Separate resolution from delivery
kind: task
type: feature
parent: null
depends_on:
- DV-001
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
- REQ-ROAD-007
tests:
- MT-ROAD-007
deliverable: Resolution history and explicit reopen action
agentic_tests:
- AG-007
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Separate resolution from delivery

Record fixed, duplicate, abandoned and cannot reproduce independently of workflow stage, code integration and deployment. Keep reopen history.

## Acceptance criteria

Close a duplicate without a PR, reopen it and merge a fix. The ticket retains the first resolution, and no release is marked shipped.
