---
schema_version: 1
id: DV-230
title: Retire stale workspace bindings
kind: task
type: feature
parent: DV-035
depends_on:
- DV-229
- DV-213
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
- SPEC-WTC-001
requirements:
- REQ-WTC-003
tests:
- MT-WTC-003
deliverable: 'Reproducible evidence: Workspace fingerprints and resume decisions.'
agentic_tests:
- AG-230
spec_revisions:
  SPEC-WTC-001: 1
execution: implement
---

# Retire stale workspace bindings

Move a checkout with continuity proof, then delete a disposable clean fixture and recreate it at the same path.

## Acceptance criteria

Only a verified supported move can preserve the binding. The recreated path requires fresh state from the correct ticket checkpoint.

## Evidence to retain

Workspace fingerprints and resume decisions.
