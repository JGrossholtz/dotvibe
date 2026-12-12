---
schema_version: 1
id: DV-259
title: Preview bulk edits and preserve conflicting records
kind: task
type: feature
parent: DV-006
depends_on:
- DV-258
- DV-253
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
- REQ-ROAD-006
tests:
- MT-ROAD-006
deliverable: 'Reproducible evidence: Per-ticket revision and disposition.'
agentic_tests:
- AG-259
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Preview bulk edits and preserve conflicting records

Preview ten target-version changes. Concurrently edit two of those tickets, then apply the preview.

## Acceptance criteria

Eight succeed and two report precise conflicts. The two newer records survive. Retrying never duplicates an update.

## Evidence to retain

Per-ticket revision and disposition.
