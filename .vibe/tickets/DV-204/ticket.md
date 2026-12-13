---
schema_version: 1
id: DV-204
title: Review selected prototype changes on a clean candidate
kind: task
type: feature
parent: DV-026
depends_on:
- DV-202
- DV-249
- DV-250
target_version: VER-001
priority: P0
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-204
  pull_request: null
specs:
- SPEC-PROTO-001
requirements:
- REQ-PROTO-006
tests:
- MT-PROTO-004
- MT-PROTO-005
- MT-PROTO-006
deliverable: 'Reproducible evidence: Original diff, selected diff, candidate SHA and review gate result.'
agentic_tests:
- AG-204
spec_revisions:
  SPEC-PROTO-001: 2
execution: implement
---

# Review selected prototype changes on a clean candidate

Make two independent changes, select one hunk and move the base to cause a conflict. Resolve it, rerun checks and prepare review.

## Acceptance criteria

The selection survives conflict. Only the chosen hunk appears. A stale test or missing authorization blocks integration.

## Evidence to retain

Original diff, selected diff, candidate SHA and review gate result.
