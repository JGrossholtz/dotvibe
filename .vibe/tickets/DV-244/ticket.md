---
schema_version: 1
id: DV-244
title: Configure paths and profiles by keyboard
kind: task
type: feature
parent: DV-107
depends_on:
- DV-209
- DV-208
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
- SPEC-DV-001
requirements:
- DV-UI-02
- DV-NFR-07
tests:
- AT-12
- MT-LOT-048
deliverable: 'Reproducible evidence: Focus sequence, error text and shared-file diff.'
agentic_tests:
- AG-244
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Configure paths and profiles by keyboard

Open Doctor, repositories, paths, workflow and instructions from the keyboard. Change a local path and submit an invalid profile.

## Acceptance criteria

Actions are reachable without dragging. Errors identify the invalid field. Machine paths stay outside shared Git data.

## Evidence to retain

Focus sequence, error text and shared-file diff.
