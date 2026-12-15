---
schema_version: 1
id: DV-326
title: Choose an analyst when resuming the saved analysis
kind: task
type: feature
parent: null
depends_on:
- DV-325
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
  work_branch: dotvibe/DV-326
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-INIT-03
- DV-SDD-01
tests:
- AT-01
- AT-05
deliverable: A resume review with a verified model and effort, preserving the approved
  inventory and cached reports.
agentic_tests:
- AG-326
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Choose an analyst when resuming the saved analysis

- Resume opens a dialog with model and effort fields, the saved revision and the number of completed reading batches. Opening or dismissing it sends no inference request.
- An explicit continuation verifies the allowed runner model and effort, then reuses unchanged cached responses. Record earlier models and the report boundary in the draft trace.
- Save the reviewed inventory with new jobs so the source branch can advance without changing the inputs of a paused analysis. Legacy checkpoints without an inventory still require a matching scope. No worktree replacement or automatic adoption.
