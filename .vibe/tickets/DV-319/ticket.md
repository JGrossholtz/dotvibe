---
schema_version: 1
id: DV-319
title: Connect the local analyst and follow project discovery from the board
kind: task
type: feature
parent: null
depends_on:
- DV-318
target_version: VER-001
priority: P1
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-319
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-INIT-02
- DV-INIT-03
- DV-WRK-01
- DV-SDD-01
- DV-FLOW-01
- DV-FLOW-06
tests:
- AT-01
- AT-05
- AT-06
- AT-09
deliverable: A guided local analyst setup, visible analysis progress and an optional eleven-stage route for standard projects.
agentic_tests:
- AG-319
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Connect the local analyst and follow project discovery from the board

The standard setup found files but left the owner with a disabled analysis button. Reuse the sample stage order without importing a print application or treating its checks as project evidence.

## Acceptance criteria

- Identify installed runners on first open. Let the owner connect Codex and choose a discovered model without editing private files. Separate account access from source sharing.
- Offer an analysis immediately. Show progress, recent paths and provisional findings while it runs, including after navigating away or refreshing. Preserve the existing review, pause, recovery and draft-only boundaries.
- Offer the eleven Print Studio stages to standard projects. Preserve pinned tickets, review and integration checks. Keep deployment explicit and free of sample scripts.
