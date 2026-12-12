---
schema_version: 1
id: DV-275
title: Compare planned and delivered scope
kind: task
type: feature
parent: DV-011
depends_on:
- DV-274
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
- REQ-ROAD-011
tests:
- MT-ROAD-011
deliverable: 'Reproducible evidence: Three sets of IDs and manifest comparison.'
agentic_tests:
- AG-275
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Compare planned and delivered scope

Defer two of twelve committed tasks, add three and deliver only the ten retained tasks in a fixture manifest.

## Acceptance criteria

The view lists ten retained, two deferred and three added. Undelivered additions remain distinct from the original commitment.

## Evidence to retain

Three sets of IDs and manifest comparison.
